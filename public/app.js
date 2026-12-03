(() => {
  const PROMPT = "$ ";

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

  // Commands. Each one receives the words after its name and returns text to print (or nothing).
  const commands = {
    help: () => "Commands: help, echo <text>, date, history, clear",
    echo: (args) => args.join(" "),
    date: () => new Date().toString(),
    history: () =>
      history.length
        ? history.map((cmd, i) => `${i + 1}  ${cmd}`).join("\n")
        : "No history yet.",
    clear: () => {
      term.clear();
      return "";
    },
  };

  const history = [];
  let historyIndex = 0;
  let line = "";

  function writeLine(text) {
    term.write(String(text).replace(/\r?\n/g, "\r\n") + "\r\n");
  }

  function writePrompt() {
    term.write(PROMPT);
  }

  function run(input) {
    const text = input.trim();
    if (!text) return;

    history.push(text);
    const [name, ...args] = text.split(/\s+/);
    const command = Object.hasOwn(commands, name) ? commands[name] : null;

    if (!command) {
      writeLine(`Unknown command: ${name}. Type "help" for a list.`);
      return;
    }

    const output = command(args);
    if (output) writeLine(output);
  }

  function submit() {
    term.write("\r\n");
    run(line);
    line = "";
    historyIndex = history.length;
    writePrompt();
  }

  function backspace() {
    if (line.length) {
      line = line.slice(0, -1);
      term.write("\b \b");
    }
  }

  function cancel() {
    term.write("^C\r\n");
    line = "";
    writePrompt();
  }

  function showHistory(step) {
    if (!history.length) return;
    historyIndex = Math.min(Math.max(historyIndex + step, 0), history.length);
    line = historyIndex < history.length ? history[historyIndex] : "";
    term.write("\x1b[2K\r" + PROMPT + line);
  }

  function handleInput(data) {
    // Arrow keys and other escape sequences start with ESC.
    if (data.startsWith("\x1b")) {
      if (data === "\x1b[A" || data === "\x1bOA") showHistory(-1); // Up
      else if (data === "\x1b[B" || data === "\x1bOB") showHistory(1); // Down
      return;
    }

    // Handle each character, so pasted text works too.
    for (const ch of data) {
      if (ch === "\r") submit();
      else if (ch === "\x7f" || ch === "\b") backspace();
      else if (ch === "\x03") cancel(); // Ctrl+C
      else if (ch === "\x0c") { // Ctrl+L
        term.clear();
        writePrompt();
        term.write(line);
      } else if (ch >= " ") {
        line += ch;
        term.write(ch);
      }
    }
  }

  term.onData(handleInput);
  term.writeln("Web Terminal. Type 'help' to see the commands.");
  writePrompt();
  term.focus();
})();
