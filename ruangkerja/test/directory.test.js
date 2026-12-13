import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../', import.meta.url));

async function launch(settings) {
  const proc = spawn(process.execPath, ['server.js'], {
    cwd, env: {...process.env, NODE_ENV:'test', PORT:'0', DATABASE_URL:'', ADMIN_PASSWORD:'', ...settings},
    stdio:['ignore','pipe','pipe']
  });
  const closed = once(proc, 'exit');
  try {
    const url = await new Promise((resolve, reject) => {
      let stderr = '';
      proc.stderr.on('data', chunk => stderr += chunk);
      proc.once('error', reject);
      proc.once('exit', code => reject(new Error('Server berhenti ' + code + ': ' + stderr)));
      proc.stdout.on('data', chunk => {
        const match = String(chunk).match(/http:\/\/[^:]+:(\d+)/);
        if (match) resolve('http://127.0.0.1:' + match[1]);
      });
    });
    return {
      call: (path, method='GET', data, cookie='') => fetch(url + path, {
        method, headers: {'Content-Type':'application/json', Cookie:cookie},
        body:data === undefined ? undefined : JSON.stringify(data)
      }),
      stop: async () => { proc.kill(); await closed; }
    };
  } catch (error) { proc.kill(); throw error; }
}

test('CRUD, validasi, konflik edit dan persistensi SQLite', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'rk-sqlite-'));
  let server = await launch({SQLITE_PATH:join(dir,'employees.db')});
  t.after(async () => { await server.stop(); await rm(dir,{recursive:true,force:true}); });
  assert.equal((await (await server.call('/api/employees')).json()).length,12);
  const data = {name:'Tes Riwayat',email:'TES@example.org',department:'Produk',role:'Analis',employment:'Tetap',joined:'2025-02-01'};
  const create = await server.call('/api/employees','POST',data);
  assert.equal(create.status,201);
  const row = await create.json();
  assert.equal(row.email,'tes@example.org');
  const path = '/api/employees/' + row.id;
  assert.equal((await server.call('/api/employees','POST',data)).status,409);
  assert.equal((await server.call(path,'PUT',{...row, joined:'2025-02-30'})).status,400);
  assert.equal((await server.call(path,'PUT',{...row,role:'Manajer'})).status,200);
  assert.equal((await server.call(path,'DELETE',{version:row.version})).status,409);
  await server.stop();
  server = await launch({SQLITE_PATH:join(dir,'employees.db')});
  const updated = (await (await server.call('/api/employees')).json()).find(p => p.id === row.id);
  assert.equal(updated.role,'Manajer');
  assert.equal((await server.call(path,'DELETE',{version:updated.version})).status,200);
  assert.equal((await (await server.call('/api/employees')).json()).length,12);
});

test('data privat, sesi login dan logout', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'rk-login-'));
  const password = 'test-only-password';
  const server = await launch({SQLITE_PATH:join(dir,'private.db'), ADMIN_PASSWORD:password});
  t.after(async () => { await server.stop(); await rm(dir,{recursive:true,force:true}); });
  assert.equal((await server.call('/api/employees')).status,401);
  const html = await (await server.call('/')).text();
  const demoPassword = html.match(/id="demo-password" value="([^"]+)"/)[1];
  const demoLogin = await server.call('/api/login','POST',{password:demoPassword});
  assert.equal(demoLogin.status,401);
  assert.equal(demoLogin.headers.get('set-cookie'),null);
  assert.equal((await server.call('/api/login','POST',{password:'invalid'})).status,401);
  const login = await server.call('/api/login','POST',{password});
  assert.equal(login.status,200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  assert.deepEqual(await (await server.call('/api/employees','GET',undefined,cookie)).json(),[]);
  assert.equal((await server.call('/api/logout','POST',{},cookie)).status,200);
  assert.equal((await server.call('/api/employees','GET',undefined,cookie)).status,401);
});
