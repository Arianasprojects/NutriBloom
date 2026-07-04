const http=require('http'),fs=require('fs'),path=require('path');
const root=process.cwd();
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json'};
http.createServer((req,res)=>{
  let u=decodeURIComponent((req.url||'/').split('?')[0]);
  if(u==='/')u='/index.html';
  const f=path.normalize(path.join(root,u));
  if(!f.startsWith(root)){res.writeHead(403);res.end('Forbidden');return;}
  fs.readFile(f,(e,d)=>{if(e){res.writeHead(404);res.end('Not found');return;}res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'});res.end(d);});
}).listen(4174,'127.0.0.1');
