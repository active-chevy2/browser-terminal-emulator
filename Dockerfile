FROM rust:1-bookworm AS wasm-builder

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    ca-certificates \
    curl \
  && rm -rf /var/lib/apt/lists/*

RUN rustup target add wasm32-unknown-unknown

RUN ARCH="$(uname -m)" && \
    case "$ARCH" in \
      x86_64) WP_ARCH="x86_64-unknown-linux-musl" ;; \
      aarch64|arm64) WP_ARCH="aarch64-unknown-linux-musl" ;; \
      *) echo "Unsupported architecture: $ARCH" && exit 1 ;; \
    esac && \
    WP_VER="v0.13.1" && \
    curl -fsSL "https://github.com/rustwasm/wasm-pack/releases/download/${WP_VER}/wasm-pack-${WP_VER}-${WP_ARCH}.tar.gz" \
      | tar -xz --strip-components=1 -C /usr/local/bin "wasm-pack-${WP_VER}-${WP_ARCH}/wasm-pack"

WORKDIR /src
RUN git clone --depth 1 https://github.com/mayflower/wasmsh.git .

RUN CRATE_MANIFEST="$(find . -mindepth 2 -maxdepth 4 -name Cargo.toml -exec grep -l 'cdylib' {} + | head -n 1)" && \
    [ -n "$CRATE_MANIFEST" ] || CRATE_MANIFEST="$(find . -mindepth 2 -maxdepth 4 -name Cargo.toml -exec grep -l 'wasm-bindgen' {} + | head -n 1)" && \
    test -n "$CRATE_MANIFEST" && \
    CRATE_DIR="$(dirname "$CRATE_MANIFEST")" && \
    echo "Building wasm crate in: $CRATE_DIR" && \
    wasm-pack build "$CRATE_DIR" --target web --release --out-dir /out --out-name wasmsh_browser && \
    rm -f /out/.gitignore /out/package.json /out/README.md

FROM nginx:alpine

RUN rm -f /etc/nginx/conf.d/default.conf

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY public/ /usr/share/nginx/html/
COPY --from=wasm-builder /out/ /usr/share/nginx/html/vendor/wasmsh/

RUN chmod -R a+rX /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --spider -q http://127.0.0.1/health || exit 1
