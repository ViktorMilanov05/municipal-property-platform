import childProcess from 'node:child_process';
import { createInterface } from 'node:readline';

const login = 'http://127.0.0.1:15050/login';

function openLogin() {
  const [command, ...args] = process.platform === 'win32' ? ['rundll32.exe', 'url.dll,FileProtocolHandler']
    : [process.platform === 'darwin' ? 'open' : 'xdg-open'];
  const { status } = childProcess.spawnSync(command, [...args, login], { stdio: 'ignore', timeout: 10000 });
  if (status !== 0) console.error('Browser launch failed. Open ' + login + ' manually.');
}

export async function forwardPorts(flags, openBrowser = false) {
  const children = [];
  const stopped = Promise.withResolvers();

  function open(target, port, remote) {
    const child = childProcess.spawn('kubectl', [...flags, 'port-forward', '--address=127.0.0.1',
      'deployment/' + target, port + ':' + remote], { stdio: ['ignore', 'pipe', 'inherit'] });
    children.push(child);
    child.once('error', stopped.reject);
    child.once('exit', () => stopped.reject(new Error('Lost ' + target + ' forwarding on port ' + port)));
    const listening = Promise.withResolvers();
    const lines = createInterface({ input: child.stdout });
    lines.on('line', line => {
      if (line.startsWith('Forwarding from 127.0.0.1:' + port + ' ')) listening.resolve();
    });
    return listening.promise;
  }

  process.once('SIGINT', stopped.resolve);
  process.once('SIGTERM', stopped.resolve);
  const timer = setTimeout(() => stopped.reject(new Error('Port forwarding timed out.')), 30000);
  try {
    const connected = Promise.all([open('portal', 15050, 5050), open('mailpit', 18025, 8025)]);
    const result = await Promise.race([connected, stopped.promise]);
    if (!Array.isArray(result)) return;
    clearTimeout(timer);
    console.log([
      'Municipal Properties is ready.',
      '  Portal    ' + login,
      '  Catalog   http://127.0.0.1:15050/catalog',
      '  Mailpit   http://127.0.0.1:18025',
      '  Accounts  citizen@municipal.test  staff@municipal.test  admin@municipal.test',
      '  Passwords in Secret/demo-credentials (see deploy/README.md)',
      'Ctrl+C closes the tunnels and leaves the workloads running.'
    ].join('\n'));
    if (openBrowser) openLogin();
    await stopped.promise;
  } finally {
    clearTimeout(timer);
    process.off('SIGINT', stopped.resolve);
    process.off('SIGTERM', stopped.resolve);
    for (const child of children) child.kill();
  }
}
