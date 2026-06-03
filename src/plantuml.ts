import * as cp from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';

export async function renderPlantUml(source: string, format: 'png' | 'svg' = 'png'): Promise<Buffer> {
  const jarPath = await resolveJarPath();
  const javaPath = await resolveJava();

  return new Promise((resolve, reject) => {
    const proc = cp.spawn(javaPath, ['-jar', jarPath, `-t${format}`, '-pipe'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const chunks: Buffer[] = [];
    const errChunks: Buffer[] = [];

    proc.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    proc.stderr.on('data', (chunk: Buffer) => errChunks.push(chunk));

    proc.on('close', (code) => {
      if (code !== 0) {
        const stderr = Buffer.concat(errChunks).toString('utf8').trim();
        reject(new Error(stderr || `PlantUML exited with code ${code}`));
        return;
      }
      const output = Buffer.concat(chunks);
      if (format === 'png' && (output.length < 8 || output[0] !== 0x89 || output[1] !== 0x50)) {
        reject(new Error('PlantUML did not produce valid PNG output.'));
        return;
      }
      resolve(output);
    });

    proc.on('error', (err) => reject(new Error(`Failed to start Java: ${err.message}`)));

    proc.stdin.write(source);
    proc.stdin.end();
  });
}

async function resolveJarPath(): Promise<string> {
  const config = vscode.workspace.getConfiguration('diagramix');
  const fromSettings: string = config.get('plantumlJarPath') ?? '';
  if (fromSettings) {
    if (!fs.existsSync(fromSettings)) {
      throw new Error(`plantumlJarPath in settings not found: ${fromSettings}`);
    }
    return fromSettings;
  }

  const fromEnv = process.env['PLANTUML_JAR'] ?? '';
  if (fromEnv && fs.existsSync(fromEnv)) return fromEnv;

  const candidates = [
    path.join(os.homedir(), '.local', 'bin', 'plantuml.jar'),
    '/usr/local/bin/plantuml.jar',
    '/usr/share/plantuml/plantuml.jar',
    '/opt/homebrew/Cellar/plantuml/plantuml.jar',
    'C:\\ProgramData\\chocolatey\\lib\\plantuml\\tools\\plantuml.jar',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }

  throw new Error(
    'plantuml.jar not found. Set "diagramix.plantumlJarPath" in VS Code settings, ' +
    'or set the PLANTUML_JAR environment variable.\n' +
    'Download from: https://plantuml.com/download'
  );
}

async function resolveJava(): Promise<string> {
  const fromEnv = process.env['JAVA_HOME'];
  if (fromEnv) {
    const bin = path.join(fromEnv, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
    if (fs.existsSync(bin)) return bin;
  }

  return new Promise((resolve, reject) => {
    cp.exec('java -version', (err) => {
      if (err) {
        reject(new Error(
          'Java not found. Install Java (JRE 8+) and ensure it is on your PATH.\n' +
          'Download from: https://adoptium.net'
        ));
      } else {
        resolve('java');
      }
    });
  });
}
