import * as vscode from 'vscode';
import { directiveForDatabase } from '../project';
import type { DbObjectInfo } from './types';

export async function openTableQuery(dbPath: string, object: DbObjectInfo): Promise<void> {
  const columns = object.columns.filter((column) => !column.hidden).map((column) => column.name);
  const projection = columns.length > 0 ? columns.join(', ') : '*';
  const content = `${directiveForDatabase(dbPath)}\nSELECT ${projection} from ${object.name};\n`;
  const document = await vscode.workspace.openTextDocument({ language: 'sql', content });
  await vscode.window.showTextDocument(document, { preview: false });
}
