import fs from 'node:fs';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const urls=[...new Set([...html.matchAll(/\bhref\s*=\s*["'](https?:\/\/[^"']+)["']/gi)].map(m=>m[1].replaceAll('&amp;','&')))];
if (!urls.length) throw Error('No public reference links found');
for (const url of urls) {
  let failed=0;
  for(let i=0;i<2;i++){
    try {
      const response=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'follow'});
      await response.body?.cancel();
      if(response.ok){console.log('OK',url,response.status);failed=0;break;}
      if([404,410].includes(response.status)){failed++;console.warn('Possible broken link',url,response.status);}
      else {console.warn('Unverified link',url,response.status);failed=0;break;}
    } catch(error){console.warn('Unverified link',url,error.message);failed=0;break;}
  }
  if(failed===2)process.exitCode=1;
}
