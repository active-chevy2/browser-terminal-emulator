const term = new Terminal({
  cursorBlink: true,
  fontFamily: 'Menlo, Consolas, "Liberation Mono", monospace',
  fontSize: 15,
  theme: {
    background: "#0b0f14",
    foreground: "#d6e2f0",
    cursor: "#5eead4",
  },
});

const fitAddon = new FitAddon.FitAddon();
term.loadAddon(fitAddon);
term.open(document.getElementById("terminal"));
fitAddon.fit();
window.addEventListener("resize", () => fitAddon.fit());

const history = [];
let historyIndex = 0;
let line = "";
let cursor = 0;
let shell = null;
let ready = false;
let currentDir = "/home/user";

function writeText(text) {
  term.write(String(text).replace(/\r?\n/g, "\r\n"));
}

function writeLine(text) {
  writeText(text);
  term.write("\r\n");
}

function getPrompt() {
  const displayDir = currentDir === "/home/user"
    ? "~"
    : currentDir.replace(/^\/home\/user(?=\/)/, "~");
  return `\x1b[38;2;94;234;212muser@web\x1b[0m:\x1b[38;2;125;211;252m${displayDir}\x1b[0m$ `;
}

function redrawLine() {
  const prompt = getPrompt();
  term.write("\x1b[2K\r" + prompt + line);
  const offsetFromEnd = line.length - cursor;
  if (offsetFromEnd > 0) {
    term.write(`\x1b[${offsetFromEnd}D`);
  }
}

function writePrompt() {
  term.write(getPrompt());
}

function parseWasmshItems(items) {
  let stdout = "";
  let stderr = "";

  for (const item of items) {
    if (item == null) continue;
    if (typeof item === "string") {
      stdout += item;
      continue;
    }
    if (item.Stdout !== undefined) {
      stdout += String(item.Stdout);
    } else if (item.Stderr !== undefined) {
      stderr += String(item.Stderr);
    } else if (item.Diagnostic !== undefined) {
      if (Array.isArray(item.Diagnostic)) {
        const [level, message] = item.Diagnostic;
        const formatted = `${level}: ${message}\n`;
        if (String(level).toLowerCase() === "error") {
          stderr += formatted;
        } else {
          stdout += formatted;
        }
      } else {
        stderr += String(item.Diagnostic) + "\n";
      }
    }
  }

  return { stdout, stderr };
}

function normaliseResult(raw) {
  if (raw == null) return { stdout: "", stderr: "" };

  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try {
        return normaliseResult(JSON.parse(trimmed));
      } catch {
        return { stdout: raw, stderr: "" };
      }
    }
    return { stdout: raw, stderr: "" };
  }

  if (Array.isArray(raw)) {
    return parseWasmshItems(raw);
  }

  if (raw instanceof Map) {
    return {
      stdout: raw.get("stdout") ?? raw.get("output") ?? "",
      stderr: raw.get("stderr") ?? raw.get("error") ?? "",
    };
  }

  if (raw.Stdout !== undefined || raw.Stderr !== undefined || raw.Diagnostic !== undefined) {
    return parseWasmshItems([raw]);
  }

  return {
    stdout: raw.stdout ?? raw.output ?? "",
    stderr: raw.stderr ?? raw.error ?? "",
  };
}

async function execInShell(commandLine) {
  const runner =
    shell.execute ||
    shell.run ||
    shell.exec ||
    shell.eval ||
    shell.step;

  if (typeof runner !== "function") {
    throw new Error("No compatible execution method found on wasmsh instance.");
  }

  return normaliseResult(await runner.call(shell, commandLine));
}

async function tryInvokeInit(target, fn) {
  if (fn.length === 0) {
    return await fn.call(target);
  }
  if (fn.length === 1) {
    try {
      return await fn.call(target, {});
    } catch {
      return await fn.call(target, undefined);
    }
  }
  return undefined;
}

async function initialiseRuntime(mod, ShellClass, instance) {
  const initPattern = /init|setup|start|boot|runtime|create|open|configure/i;

  for (const [key, fn] of Object.entries(mod)) {
    if (
      key !== "default" &&
      key !== "initSync" &&
      typeof fn === "function" &&
      !fn.prototype &&
      initPattern.test(key)
    ) {
      try {
        await tryInvokeInit(undefined, fn);
      } catch {
        // Ignore incompatible helper signatures.
      }
    }
  }

  if (ShellClass) {
    for (const name of Object.getOwnPropertyNames(ShellClass)) {
      if (
        name !== "length" &&
        name !== "name" &&
        name !== "prototype" &&
        name !== "__wrap" &&
        typeof ShellClass[name] === "function" &&
        initPattern.test(name)
      ) {
        try {
          const created = await tryInvokeInit(ShellClass, ShellClass[name]);
          if (created && typeof created === "object") {
            instance = created;
          }
        } catch {
          // Ignore incompatible static helpers.
        }
      }
    }
  }

  if (instance) {
    const proto = Object.getPrototypeOf(instance);
    for (const name of Object.getOwnPropertyNames(proto)) {
      if (
        name !== "constructor" &&
        name !== "free" &&
        typeof instance[name] === "function" &&
        initPattern.test(name)
      ) {
        try {
          await tryInvokeInit(instance, instance[name]);
        } catch {
          // Ignore incompatible instance methods.
        }
      }
    }
  }

  return instance;
}

async function syncWorkingDirectory() {
  try {
    if (typeof shell.cwd === "function") {
      const dir = await shell.cwd();
      if (dir) currentDir = String(dir).trim();
      return;
    }
    if (typeof shell.pwd === "function") {
      const dir = await shell.pwd();
      if (dir) currentDir = String(dir).trim();
      return;
    }
    const { stdout } = await execInShell("pwd");
    if (stdout && stdout.trim().startsWith("/")) {
      currentDir = stdout.trim();
    }
  } catch {
    // Keep last known working directory if querying fails.
  }
}

async function run(input) {
  const text = input.trim();
  if (!text) return;

  history.push(text);
  historyIndex = history.length;

  if (text === "clear") {
    term.clear();
    return;
  }

  try {
    const { stdout, stderr } = await execInShell(text);
    if (stdout) {
      writeText(stdout);
      if (!stdout.endsWith("\n")) term.write("\r\n");
    }
    if (stderr) {
      term.write("\x1b[38;2;248;113;113m");
      writeText(stderr);
      if (!stderr.endsWith("\n")) term.write("\r\n");
      term.write("\x1b[0m");
    }
    await syncWorkingDirectory();
  } catch (err) {
    term.write("\x1b[38;2;248;113;113m");
    writeLine(err?.message || String(err));
    term.write("\x1b[0m");
  }
}

async function submit() {
  term.write("\r\n");
  const current = line;
  line = "";
  cursor = 0;
  ready = false;
  await run(current);
  ready = true;
  writePrompt();
}

function backspace() {
  if (cursor > 0) {
    line = line.slice(0, cursor - 1) + line.slice(cursor);
    cursor -= 1;
    redrawLine();
  }
}

function deleteForward() {
  if (cursor < line.length) {
    line = line.slice(0, cursor) + line.slice(cursor + 1);
    redrawLine();
  }
}

function deleteWordBackward() {
  if (cursor === 0) return;
  const before = line.slice(0, cursor).replace(/\s+$/, "");
  const wordStart = before.lastIndexOf(" ") + 1;
  line = line.slice(0, wordStart) + line.slice(cursor);
  cursor = wordStart;
  redrawLine();
}

function cancel() {
  term.write("^C\r\n");
  line = "";
  cursor = 0;
  writePrompt();
}

function showHistory(step) {
  if (!history.length) return;
  historyIndex = Math.min(Math.max(historyIndex + step, 0), history.length);
  line = historyIndex < history.length ? history[historyIndex] : "";
  cursor = line.length;
  redrawLine();
}

function handleInput(data) {
  if (!ready) return;

  if (data.startsWith("\x1b")) {
    if (data === "\x1b[A" || data === "\x1bOA") showHistory(-1);
    else if (data === "\x1b[B" || data === "\x1bOB") showHistory(1);
    else if (data === "\x1b[D" || data === "\x1bOD") {
      if (cursor > 0) {
        cursor -= 1;
        term.write("\x1b[D");
      }
    } else if (data === "\x1b[C" || data === "\x1bOC") {
      if (cursor < line.length) {
        cursor += 1;
        term.write("\x1b[C");
      }
    } else if (data === "\x1b[H" || data === "\x1b[1~") {
      cursor = 0;
      redrawLine();
    } else if (data === "\x1b[F" || data === "\x1b[4~") {
      cursor = line.length;
      redrawLine();
    } else if (data === "\x1b[3~") {
      deleteForward();
    }
    return;
  }

  for (const ch of data) {
    if (ch === "\r") {
      void submit();
      return;
    } else if (ch === "\x7f" || ch === "\b") {
      backspace();
    } else if (ch === "\x03") {
      cancel();
    } else if (ch === "\x0c") {
      term.clear();
      redrawLine();
    } else if (ch === "\x01") {
      cursor = 0;
      redrawLine();
    } else if (ch === "\x05") {
      cursor = line.length;
      redrawLine();
    } else if (ch === "\x15") {
      line = line.slice(cursor);
      cursor = 0;
      redrawLine();
    } else if (ch === "\x17") {
      deleteWordBackward();
    } else if (ch >= " ") {
      line = line.slice(0, cursor) + ch + line.slice(cursor);
      cursor += 1;
      redrawLine();
    }
  }
}

async function boot() {
  term.onData(handleInput);
  term.writeln("Initialising WebAssembly POSIX shell...");

  try {
    const mod = await import("/vendor/wasmsh/wasmsh_browser.js");
    if (typeof mod.default === "function") {
      await mod.default("/vendor/wasmsh/wasmsh_browser_bg.wasm");
    }

    const ShellClass =
      mod.WasmShell ||
      mod.BrowserShell ||
      mod.Shell ||
      Object.values(mod).find((v) => typeof v === "function" && v.prototype);

    const rawInstance = ShellClass ? new ShellClass() : mod;
    shell = await initialiseRuntime(mod, ShellClass, rawInstance);

    const probe = await execInShell("pwd");
    if (probe.stderr && /runtime not initialized/i.test(probe.stderr)) {
      const modExports = Object.keys(mod).join(", ");
      const protoMethods = ShellClass
        ? Object.getOwnPropertyNames(ShellClass.prototype).join(", ")
        : "none";
      const staticMethods = ShellClass
        ? Object.getOwnPropertyNames(ShellClass).join(", ")
        : "none";
      throw new Error(
        `Runtime still uninitialised.\nModule exports: [${modExports}]\nStatic methods: [${staticMethods}]\nInstance methods: [${protoMethods}]`
      );
    }

    await execInShell(
      [
        "mkdir -p /home/user",
        "export HOME=/home/user USER=user LOGNAME=user",
        "cd /home/user",
        "printf 'Welcome to the unprivileged browser POSIX shell.\\nType `help` or try pipes, variables, and file redirection.\\n' > /home/user/README.txt",
      ].join(" && ")
    );
    await syncWorkingDirectory();

    term.clear();
    term.writeln("WebAssembly POSIX Shell (non-root user sandbox). Type 'help' to begin.");
    ready = true;
    writePrompt();
    term.focus();
  } catch (err) {
    term.write("\x1b[38;2;248;113;113m");
    writeLine("Failed to load Wasm shell runtime: " + (err?.message || String(err)));
    term.write("\x1b[0m");
  }
}

void boot();
