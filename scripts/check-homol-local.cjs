// Checks local workspaces only. Never installs, switches branches or pushes.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const net = require('node:net');
const root = path.resolve(__dirname, '..', '..');
const projects = ['daruix-hub-shell', 'mfe-daruix-cadastros', 'mfe-daruix-obras', 'daruix-mfe-remessas', 'mfe-daruix-ordens-compra'];
const expected = { '@daruix/hub-ui':'3.0.5-homol.1', '@daruix/hub-auth':'0.0.18-homol.1', '@angular/core':'21.2.20', '@angular/common':'21.2.20', '@angular/router':'21.2.20', '@angular-architects/native-federation':'21.2.5', '@ionic/angular':'8.8.21', '@ionic/core':'8.8.21', 'ionicons':'8.1.1', 'rxjs':'7.8.2' };
const errors = [];
const read = f => JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
for (const name of projects) {
  const dir = path.join(root,name);
  try {
    const branch = execFileSync('git',['-C',dir,'branch','--show-current'],{encoding:'utf8'}).trim();
    if (branch !== 'homol') errors.push(`${name}: branch ${branch || '(detached)'}; esperada homol.`);
    if (!read(path.join(dir,'package.json')).scripts['start:homol']) errors.push(`${name}: start:homol ausente.`);
    for (const [dep,version] of Object.entries(expected)) {
      const file = path.join(dir,'node_modules',dep,'package.json');
      const actual = fs.existsSync(file) ? read(file).version : '(ausente)';
      if (actual !== version) errors.push(`${name}: ${dep} ${actual}; esperado ${version}. Execute npm ci neste projeto.`);
    }
    if (!fs.existsSync(path.join(dir,'node_modules','@angular','cli','package.json'))) errors.push(`${name}: Angular CLI ausente.`);
  } catch (e) { errors.push(`${name}: ${e.message}`); }
}
async function checkPort(port) {
  await new Promise(resolve => {
    const server = net.createServer();
    server.once('error',e=>{errors.push(`Porta ${port} indisponivel: ${e.code}`);resolve();});
    server.listen(port,'127.0.0.1',()=>server.close(resolve));
  });
}
(async()=>{
  for (const port of [5200,5201,5202,5203,5204]) await checkPort(port);
  try {
    const response = await fetch('http://localhost:8002/api/auth/me/',{signal:AbortSignal.timeout(5000)});
    if(response.status!==401) errors.push(`BFF HML: HTTP ${response.status}; esperado 401 sem JWT.`);
  } catch(e) { errors.push(`BFF HML indisponivel na porta 8002: ${e.message}`); }
  if(errors.length){console.error(errors.join('\n'));process.exitCode=1;return;}
  console.log('[OK] Branches, dependencias, portas e resposta do BFF verificadas.');
  console.log('Acesse http://localhost:5200 somente depois que todos os remotes iniciarem.');
})();
