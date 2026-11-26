import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import type { Cell, QueryResults } from '../types';
import { serializeResult, type CopyFormat } from './serialize';

interface CopyMessage {
  type: 'copy';
  format: CopyFormat;
  index: number;
}

interface ReadyMessage {
  type: 'ready';
}

interface CopyCellMessage {
  type: 'copyCell';
  index: number;
  renderId: number;
  row: number;
  column: number;
}

type WebviewMessage = CopyMessage | ReadyMessage | CopyCellMessage;

export class ResultsView implements vscode.WebviewViewProvider {
  public static readonly viewId = 'sqlient.results';

  private view: vscode.WebviewView | undefined;
  private latest: QueryResults | undefined;
  private renderId = 0;

  public constructor(private readonly extensionUri: vscode.Uri) {}

  public resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'media')],
    };
    view.webview.html = this.buildHtml(view.webview);
    view.webview.onDidReceiveMessage((message: WebviewMessage) => {
      void this.handleMessage(message);
    });
    view.onDidDispose(() => {
      if (this.view === view) {
        this.view = undefined;
      }
    });
  }

  public async showResults(results: QueryResults): Promise<void> {
    this.latest = results;
    this.renderId += 1;

    if (this.view) {
      // Reveal the panel without moving keyboard focus off the editor.
      if (!this.view.visible) {
        this.view.show(true);
      }
    } else {
      // First reveal in a fresh window: the webview does not exist yet.
      try {
        await vscode.commands.executeCommand(`${ResultsView.viewId}.focus`);
      } catch {
        // The view may not be available yet; it will pick up the payload when it resolves.
      }
    }

    this.postResults(results, this.renderId);
  }

  private postResults(results: QueryResults, renderId: number): void {
    void this.view?.webview.postMessage({
      type: 'render',
      results,
      renderId,
    });
  }

  private async handleMessage(message: WebviewMessage): Promise<void> {
    if (message.type === 'ready') {
      if (this.latest) {
        this.postResults(this.latest, this.renderId);
      }
      return;
    }

    if (message.type === 'copy') {
      const statement = this.latest?.statements.find((entry) => entry.index === message.index);
      if (!statement) {
        return;
      }
      const text = serializeResult(statement, message.format);
      await vscode.env.clipboard.writeText(text);
      vscode.window.setStatusBarMessage(
        `SQLient: copied statement ${message.index} as ${message.format.toUpperCase()}`,
        2500,
      );
      return;
    }

    if (message.type === 'copyCell') {
      await this.copyCell(message);
    }
  }

  private async copyCell(message: CopyCellMessage): Promise<void> {
    // The webview's DOM reflects the last render it received; ignore clicks from an older
    // snapshot if results were replaced in the meantime.
    if (message.renderId !== this.renderId) {
      return;
    }
    if (![message.index, message.row, message.column].every((value) => Number.isInteger(value) && value >= 0)) {
      return;
    }

    const statement = this.latest?.statements.find((entry) => entry.index === message.index);
    const cell = statement?.rows?.[message.row]?.[message.column];
    if (cell === undefined) {
      return;
    }

    await vscode.env.clipboard.writeText(cellToText(cell));
    void this.view?.webview.postMessage({ type: 'copied' });
  }

  private buildHtml(webview: vscode.Webview): string {
    const nonce = randomBytes(16).toString('hex');
    const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'media', 'main.js'));
    const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'media', 'main.css'));

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data:; style-src ${webview.cspSource}; font-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
  <link rel="stylesheet" href="${styleUri}">
  <title>SQLient Results</title>
</head>
<body>
  <div id="toolbar">
    <span id="target" class="target"></span>
    <span id="meta" class="meta"></span>
    <span class="spacer"></span>
    <select id="format" title="Clipboard format">
      <option value="csv">CSV</option>
      <option value="json">JSON</option>
      <option value="tsv">TSV</option>
    </select>
    <button id="copy" title="Copy the active result to the clipboard">Copy</button>
  </div>
  <div id="tabs" role="tablist"></div>
  <div id="content" role="tabpanel"></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}

function cellToText(cell: Cell): string {
  if (cell === null) {
    return 'NULL';
  }
  if (typeof cell === 'string') {
    return cell;
  }
  if (typeof cell === 'number') {
    return String(cell);
  }
  if (cell.$type === 'bigint') {
    return cell.value;
  }
  return `0x${cell.hex}`;
}
