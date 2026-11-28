import {readFile,writeFile} from 'node:fs/promises';
import {createHash,createPrivateKey,sign} from 'node:crypto';
const [zip,version,out='update-manifest.json']=process.argv.slice(2);
if(!zip||!/^1\.0\.[0-9]{1,12}$/.test(version||'')||!process.env.ALABANZA_UPDATE_PRIVATE_KEY)throw Error('Usage: update:sign ZIP 1.0.N OUTPUT (private key environment required)');
const checksum=createHash('sha256').update(await readFile(zip)).digest('hex');
const payload=Buffer.from(JSON.stringify({schema:1,nativeCompatibility:1,version,checksum,url:'https://github.com/joshuagg86/alabanza/releases/download/web-v'+version+'/alabanza.zip'}));
const key=createPrivateKey(process.env.ALABANZA_UPDATE_PRIVATE_KEY);
if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails.modulusLength<2048)throw Error('RSA signing key of at least 2048 bits required');
await writeFile(out,JSON.stringify({payload:payload.toString('base64'),signature:sign('sha256',payload,key).toString('base64')}));
