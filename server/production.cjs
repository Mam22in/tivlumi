const fs = require('node:fs');
const path = require('node:path');
const tls = require('node:tls');
const {DatabaseSync} = require('node:sqlite');

// SQLite's application identifier distinguishes a production database from a demo or unrelated file.
const applicationId = 0x43535052;
function configuration(env) {
  const url = new URL(env.SPROUT_ORIGIN);
  if (url.protocol !== 'https:' || url.origin !== env.SPROUT_ORIGIN)
    throw Error('SPROUT_ORIGIN must be a canonical HTTPS origin without a trailing slash.');
  const transport=env.SPROUT_TRANSPORT||'tls';
  if(!['tls','loopback-proxy'].includes(transport))throw Error('Invalid SPROUT_TRANSPORT.');
  const required=['SPROUT_DATABASE','SPROUT_MFA_KEY_FILE'];
  if(transport==='tls')required.push('SPROUT_TLS_KEY','SPROUT_TLS_CERT');
  for (const key of required) {
    if (!env[key] || !path.isAbsolute(env[key])) throw Error(key + ' requires an absolute path.');
  }
  const filename = env.SPROUT_DATABASE;
  if (path.resolve(filename).toLowerCase() === path.resolve(__dirname,'data/pilot.sqlite').toLowerCase())
    throw Error('Choose a separate production database.');
  let https;
  if(transport==='tls'){
    https={key:fs.readFileSync(env.SPROUT_TLS_KEY),cert:fs.readFileSync(env.SPROUT_TLS_CERT),minVersion:'TLSv1.2'};
    tls.createSecureContext(https);
  }
  const port=transport==='loopback-proxy'?Number(env.SPROUT_PORT||4182):Number(url.port||443);
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid listener port.');
  const hex=fs.readFileSync(env.SPROUT_MFA_KEY_FILE,'utf8').trim();
  if(!/^[a-f0-9]{64}$/i.test(hex))throw Error('MFA key file must contain a 32-byte hexadecimal key.');
  if(env.SPROUT_TEST_INBOX && env.SPROUT_TEST_INBOX!=='1')throw Error('SPROUT_TEST_INBOX must be 1 when enabled.');
  if(env.SPROUT_TEST_INBOX && !['127.0.0.1','localhost','[::1]'].includes(url.hostname))throw Error('Test inbox requires a loopback origin.');
  return {localInbox:env.SPROUT_TEST_INBOX==='1',mfaKey:Buffer.from(hex,'hex'),origin:url.origin, port, filename, https, transport};
}
async function prepare(env) {
  const config = configuration(env);
  let owner;
  if (fs.existsSync(config.filename) && fs.statSync(config.filename).size) {
    const db = new DatabaseSync(config.filename,{readOnly:true});
    try {
      if (db.prepare('PRAGMA application_id').get().application_id !== applicationId)
        throw Error('Refusing to use an unrecognized database. Start with a new production database path.');
    } finally { db.close(); }
  } else {
      const email = (env.SPROUT_OWNER_EMAIL||'').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254) throw Error('Invalid owner email.');
      if(!env.SPROUT_OWNER_PASSWORD_FILE||!path.isAbsolute(env.SPROUT_OWNER_PASSWORD_FILE))throw Error('Owner password file requires an absolute path.');
      const password = fs.readFileSync(env.SPROUT_OWNER_PASSWORD_FILE,'utf8').replace(/\r?\n$/,'');
      if (password.length < 16 || password.length > 256) throw Error('Owner password must be 16–256 characters.');
      owner={email,password};
  }
  const {createApp} = require('./server.cjs');
  const app = createApp(config.filename, config);
  try {
    if (owner) await app.store.bootstrapOwner(owner.email,owner.password,applicationId);
    return {app,config};
  } catch (err) { app.store.db.close(); throw err; }
}
module.exports = {prepare,configuration,applicationId};
