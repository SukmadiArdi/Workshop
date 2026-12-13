import { sampleEmployees } from './demo.js';

const $ = id => document.getElementById(id);
const state = { people: [], tab: 'directory', page: 1, size: 8, editing: null, visitorDemo: false };
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const field = name => $('employee-form').elements.namedItem(name);
const fields = ['name','email','role','department','employment','joined'];
let messageTimer;

function message(text) {
  clearTimeout(messageTimer);
  $('notice').textContent = text;
  messageTimer = setTimeout(() => $('notice').textContent = '', 5500);
}

function showLogin() {
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  state.visitorDemo = false;
  state.tab = 'directory';
  state.page = 1;
  state.people = [];
  state.editing = null;
  $('search').value = $('dept').value = $('status').value = '';
  $('password').value = $('login-error').textContent = $('copy-status').textContent = '';
  $('employee-form').reset();
  $('rows').replaceChildren();
  $('groups').replaceChildren();
  $('workspace').hidden = true;
  document.querySelector('header').hidden = true;
  $('login').hidden = false;
  $('password').focus();
}

async function api(url, method = 'GET', value) {
  let response;
  try {
    response = await fetch(url, { method, headers: value ? {'Content-Type':'application/json'} : {},
      body: value ? JSON.stringify(value) : undefined });
  } catch { throw new Error('Koneksi terputus. Periksa jaringan lalu coba lagi.'); }
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && url !== '/api/login') showLogin();
    throw new Error(result.error || 'Permintaan gagal.');
  }
  return result;
}

function departments() {
  return [...new Set(state.people.map(p => p.department))].sort((a,b) => a.localeCompare(b,'id'));
}
function filtered() {
  const search = $('search').value.toLocaleLowerCase('id').trim();
  return state.people.filter(p => (!$('dept').value || p.department === $('dept').value)
    && (!$('status').value || p.employment === $('status').value)
    && [p.name,p.email,p.role].some(v => v.toLocaleLowerCase('id').includes(search)));
}

function render() {
  const names = departments();
  const old = $('dept').value;
  $('dept').replaceChildren(new Option('Semua departemen',''), ...names.map(v => new Option(v,v)));
  if (names.includes(old)) $('dept').value = old;
  $('dept-list').replaceChildren(...names.map(v => new Option(v,v)));
  $('total').textContent = state.people.length;
  for (const type of ['Tetap','Kontrak','Magang']) $(type.toLowerCase()).textContent = state.people.filter(p => p.employment === type).length;
  const directory = state.tab === 'directory';
  $('directory').hidden = !directory;
  $('departments').hidden = directory;
  $('title').textContent = directory ? 'Direktori karyawan' : 'Departemen';
  $('crumb').textContent = directory ? 'Direktori' : 'Departemen';
  document.title = $('title').textContent + ' · Ruangkerja';
  $('subtitle').textContent = directory ? 'Kelola profil, jabatan, dan status kerja anggota tim Anda.' : 'Lihat anggota tim di setiap departemen.';
  for (const tab of document.querySelectorAll('[data-tab]')) {
    tab.classList.toggle('selected', tab.dataset.tab === state.tab);
    tab.setAttribute('aria-pressed',String(tab.dataset.tab === state.tab));
  }
  $('groups').innerHTML = names.map((name,i) => `<button class="group" data-group="${i}"><i class="ti ti-building-community"></i><span><strong>${escape(name)}</strong><small>${state.people.filter(p=>p.department===name).length} karyawan</small></span></button>`).join('') || '<p>Departemen akan muncul setelah karyawan ditambahkan.</p>';
  const people = filtered();
  const pages = Math.max(1, Math.ceil(people.length / state.size));
  state.page = Math.min(state.page, pages);
  const start = (state.page - 1) * state.size;
  const items = people.slice(start, start + state.size);
  const styles = {Tetap:'mint', Kontrak:'blue', Magang:'amber'};
  $('rows').innerHTML = items.map(p => {
    const initials = p.name.split(/\s+/).slice(0,2).map(v => [...v][0]).join('').toLocaleUpperCase('id');
    const tone = p.name.codePointAt(0) % 5;
    return `<tr><td><div class="person"><span aria-hidden="true" class="avatar tone${tone}">${escape(initials)}</span><div><strong>${escape(p.name)}</strong><small>${escape(p.email)}</small></div></div></td><td>${escape(p.department)}</td><td>${escape(p.role)}</td><td><span class="badge ${styles[p.employment]}">${escape(p.employment)}</span></td><td><button class="icon edit" data-edit="${escape(p.id)}" title="Edit karyawan" aria-label="Edit ${escape(p.name)}"><i class="ti ti-pencil"></i></button></td></tr>`;
  }).join('');
  $('empty').hidden = people.length > 0;
  $('empty-title').textContent = state.people.length ? 'Karyawan tidak ditemukan' : 'Direktori masih kosong';
  $('empty-copy').textContent = state.people.length ? 'Coba kata kunci atau filter lain.' : 'Tambahkan karyawan pertama untuk mulai mengisi direktori.';
  $('range').textContent = people.length ? `Menampilkan ${start+1}–${start+items.length} dari ${people.length} karyawan` : '0 karyawan';
  $('page').textContent = state.page + ' / ' + pages;
  $('prev').disabled = state.page <= 1;
  $('next').disabled = state.page >= pages;
  $('export').disabled = !people.length;
}
async function refresh() {
  state.people = (await api('/api/employees')).sort((a,b) => a.name.localeCompare(b.name,'id'));
  render();
}
async function start() {
  const session = await api('/api/session');
  $('local-workspace').hidden = !session.demo;
  if (!session.authenticated || session.demo) return showLogin();
  await refresh();
  showWorkspace('Admin HR', 'Administrator');
}

function showWorkspace(identity, mode) {
  $('identity').textContent = identity;
  $('mode').textContent = mode;
  $('logout').hidden = false;
  $('login').hidden = true;
  $('workspace').hidden = false;
  document.querySelector('header').hidden = false;
}

function editor(person = null) {
  state.editing = person;
  $('form-error').textContent = '';
  $('employee-form').reset();
  if (person) for (const key of fields) field(key).value = person[key];
  else field('joined').value = new Intl.DateTimeFormat('sv-SE',{ timeZone:'Asia/Jakarta' }).format(new Date());
  $('delete').hidden = !person;
  $('editor-title').textContent = person ? 'Edit karyawan' : 'Tambah karyawan';
  $('editor').showModal();
  field('name').focus();
}

$('create').onclick = () => editor();
$('rows').onclick = event => {
  const btn = event.target.closest('[data-edit]');
  if (btn) editor(state.people.find(p => p.id === btn.dataset.edit));
};
$('groups').onclick = event => {
  const btn = event.target.closest('[data-group]');
  if (!btn) return;
  $('dept').value = departments()[Number(btn.dataset.group)];
  $('search').value = $('status').value = '';
  state.page = 1; state.tab = 'directory'; render();
};
for (const tab of document.querySelectorAll('[data-tab]')) tab.onclick = () => { state.tab = tab.dataset.tab; render(); };
for (const id of ['search','dept','status']) $(id).addEventListener(id === 'search' ? 'input' : 'change', () => { state.page = 1; render(); });
$('prev').onclick = () => { state.page--; render(); };
$('next').onclick = () => { state.page++; render(); };
for (const button of document.querySelectorAll('.close')) button.onclick = () => button.closest('dialog').close();

$('employee-form').onsubmit = async event => {
  event.preventDefault();
  const p = state.editing;
  const data = Object.fromEntries(new FormData(event.currentTarget));
  $('save').disabled = true;
  $('form-error').textContent = '';
  try {
    let saved;
    if (state.visitorDemo) {
      for (const key of fields) data[key] = data[key].trim();
      if (fields.some(key => !data[key])) throw new Error('Periksa kembali isian formulir.');
      data.email = data.email.toLowerCase();
      if (state.people.some(row => row.id !== p?.id && row.email === data.email)) throw new Error('Email sudah terdaftar.');
      saved = { ...data, id: p?.id ?? crypto.randomUUID() };
    } else {
      saved = await api(p ? '/api/employees/' + p.id : '/api/employees', p ? 'PUT' : 'POST', {...data, version:p?.version});
    }
    state.people = [...state.people.filter(row => row.id !== saved.id), saved].sort((a,b)=>a.name.localeCompare(b.name,'id'));
    $('search').value = $('dept').value = $('status').value = '';
    state.tab = 'directory';
    state.page = Math.floor(state.people.findIndex(row => row.id === saved.id) / state.size) + 1;
    $('editor').close(); render(); message(p ? 'Perubahan tersimpan.' : 'Karyawan ditambahkan.');
  } catch (e) { $('form-error').textContent = e.message; }
  finally { $('save').disabled = false; }
};
$('delete').onclick = () => {
  $('confirm-copy').textContent = 'Profil ' + state.editing.name + ' akan dihapus dari direktori.';
  $('delete-error').textContent = '';
  $('confirm').showModal();
};
$('remove').onclick = async () => {
  const p = state.editing;
  $('remove').disabled = true;
  try {
    if (!state.visitorDemo) await api('/api/employees/' + p.id,'DELETE',{version:p.version});
    state.people = state.people.filter(row => row.id !== p.id);
    $('confirm').close(); $('editor').close(); render(); message('Karyawan dihapus.');
  } catch (e) { $('delete-error').textContent = e.message; }
  finally { $('remove').disabled = false; }
};
$('export').onclick = () => {
  const cells = [['Nama lengkap','Email kerja','Jabatan','Departemen','Status kerja','Tanggal bergabung'],
    ...filtered().map(p => fields.map(key => p[key]))];
  const csv = cells.map(row => row.map(value => {
    const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"','""') + '"';
  }).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a'); link.href = url; link.download = 'direktori-karyawan.csv'; link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
};
$('copy-demo').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('demo-password').value);
    $('copy-status').textContent = 'Tersalin. Tempel di kolom kata sandi.';
    $('password').focus();
  } catch {
    $('demo-password').focus();
    $('demo-password').select();
    $('copy-status').textContent = 'Kata sandi dipilih. Gunakan perintah Salin di perangkat Anda.';
  }
};
$('local-workspace').onclick = async () => {
  try { await refresh(); showWorkspace('Admin HR', 'Demo lokal'); }
  catch (e) { $('login-error').textContent = e.message; }
};
$('login-form').onsubmit = async event => {
  event.preventDefault();
  $('login-error').textContent = '';
  if ($('password').value === $('demo-password').defaultValue) {
    state.visitorDemo = true;
    state.people = sampleEmployees().map(person => ({ ...person, id: crypto.randomUUID() }));
    $('password').value = '';
    render();
    showWorkspace('Pengunjung', 'Demo · Data contoh');
    return;
  }
  try { await api('/api/login','POST',{password:$('password').value}); $('password').value = ''; await start(); }
  catch (e) { $('login-error').textContent = e.message; }
};
$('logout').onclick = async () => {
  if (state.visitorDemo || !$('local-workspace').hidden) return showLogin();
  try { await api('/api/logout','POST',{}); showLogin(); }
  catch (e) { message(e.message); }
};
start().catch(e => { $('notice').textContent = e.message + ' Muat ulang halaman untuk mencoba lagi.'; });
