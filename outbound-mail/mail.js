import {makeAuditedFetch} from '../portal-audit.mjs?v=entra-history261231h';
const fetch=makeAuditedFetch("Outbound Mail");
const trackingPattern = /^1Z[A-Z0-9]{16}$/;
const imagePattern = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export async function renderMail(view, signal, {node, hero, getToken}) {
  hero(view, 'Outbound Mail', 'Keep drop-off receipts and UPS tracking history together.');
  const root = 'https://graph.microsoft.com/v1.0/me/drive/root';
  const path = ['Triton Management Portal', '_System Administration', 'Outbound Mail'].map(encodeURIComponent).join('/');
  const endpoint = root + ':/' + path;
  const request = (url, token, options = {}) => fetch(url, {
    ...options, signal, cache: 'no-store',
    headers: {Authorization: 'Bearer ' + token, ...options.headers}
  });
  const bar = node('div', '', 'operations-controls');
  const search = node('input');
  search.type = 'search';
  search.placeholder = 'Search tracking number or reference';
  search.setAttribute('aria-label', search.placeholder);
  const refresh = node('button', 'Refresh');
  const add = node('button', 'Add UPS receipt', 'primary');
  bar.append(search, refresh, add);
  const status = node('p', '', 'operations-status');
  status.setAttribute('role', 'status');
  const list = node('div', '', 'mail-grid');
  view.append(bar, status, list);
  let records = [];
  let incomplete = false;

  function draw() {
    const term = search.value.trim().toLowerCase();
    const visible = records.filter(r => [r.tracking, r.reference].some(s => String(s ?? '').toLowerCase().includes(term)));
    list.replaceChildren();
    for (const receipt of visible) {
      const card = node('article', '', 'operation-record');
      const title = node('div', '', 'operation-record-heading');
      title.append(node('h2', receipt.reference || 'UPS package'), node('span', receipt.carrierStatus || 'Drop-off recorded', 'operation-badge'));
      card.append(title, node('p', 'Dropped off ' + receipt.dropoff.replace('T', ' ')));
      if (receipt.checkedAt) {
        card.append(node('p', 'UPS last checked ' + new Date(receipt.checkedAt).toLocaleString()));
      } else {
        card.append(node('p', 'Carrier status pending. Open Track on UPS for the latest scans.'));
      }
      if (receipt.events?.length) {
        const history = node('details');
        history.append(node('summary', 'UPS tracking history'));
        const events = node('ol');
        for (const event of receipt.events) events.append(node('li', [event.date, event.time, event.description].filter(Boolean).join(' · ')));
        history.append(events);
        card.append(history);
      }
      if (imagePattern.test(receipt.image)) {
        const thumbnail = node('button', '', 'mail-thumbnail');
        thumbnail.setAttribute('aria-label', 'Enlarge receipt for ' + receipt.tracking);
        const image = node('img');
        image.src = receipt.image;
        image.alt = 'UPS drop-off receipt';
        image.loading = 'lazy';
        thumbnail.append(image);
        thumbnail.onclick = () => {
          const dialog = node('dialog', '', 'operation-dialog mail-preview');
          const close = node('button', 'Close receipt');
          close.onclick = () => dialog.close();
          const full = image.cloneNode();
          full.loading = 'eager';
          dialog.append(close, full);
          view.append(dialog);
          dialog.onclose = () => dialog.remove();
          dialog.showModal();
        };
        card.append(thumbnail);
      }
      const tracking = node('p', receipt.tracking, 'mail-tracking');
      const actions = node('div', '', 'operations-controls');
      const copy = node('button', 'Copy tracking number');
      copy.onclick = async () => {
        try { await navigator.clipboard.writeText(receipt.tracking); copy.textContent = 'Copied'; }
        catch { status.textContent = 'Select the tracking number to copy it.'; }
      };
      const track = node('a', 'Track on UPS');
      track.href = 'https://www.ups.com/track?tracknum=' + encodeURIComponent(receipt.tracking);
      track.target = '_blank';
      track.rel = 'noopener noreferrer';
      actions.append(copy, track);
      card.append(tracking, actions);
      list.append(card);
    }
    if (!visible.length && !incomplete) list.append(node('p', records.length ? 'No matching receipts.' : 'No outbound receipts yet.'));
  }

  async function load() {
    refresh.disabled = true;
    status.textContent = 'Loading receipts…';
    try {
      const token = await getToken();
      let url = endpoint + ':/children?$select=name,@microsoft.graph.downloadUrl';
      const files = [];
      while (url) {
        if (new URL(url).origin !== 'https://graph.microsoft.com') throw Error('Unexpected OneDrive address.');
        const response = await request(url, token);
        if (response.status === 404 && files.length === 0) break;
        if (!response.ok) throw Error('OneDrive could not list receipts (' + response.status + ').');
        const page = await response.json();
        files.push(...page.value.filter(file => file.name.endsWith('.json') && trackingPattern.test(file.name.slice(0, -5))));
        url = page['@odata.nextLink'];
      }
      const results = await Promise.allSettled(files.map(async file => {
        const response = await fetch(file['@microsoft.graph.downloadUrl'], {signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer'});
        if (!response.ok) throw Error('Receipt download failed.');
        const receipt = await response.json();
        if (receipt.tracking !== file.name.slice(0, -5) || typeof receipt.dropoff !== 'string') throw Error('Invalid receipt.');
        return receipt;
      }));
      records = results.filter(r => r.status === 'fulfilled').map(r => r.value).sort((a,b) => b.dropoff.localeCompare(a.dropoff));
      incomplete = results.length !== records.length;
      status.textContent = incomplete ? 'Some receipts could not load. Refresh to retry.' : records.length + ' saved receipts';
      draw();
    } catch (error) {
      if (!signal.aborted) status.textContent = error.message;
    } finally {
      refresh.disabled = false;
    }
  }

  async function ensureFolder(token) {
    const folder = await request(endpoint, token);
    if (folder.ok) return;
    if (folder.status !== 404) throw Error('OneDrive could not open the receipts folder.');
    const parent = root + ':/' + path.slice(0, path.lastIndexOf('/')) + ':/children';
    const created = await request(parent, token, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({name: 'Outbound Mail', folder: {}, '@microsoft.graph.conflictBehavior': 'fail'})
    });
    if (!created.ok && created.status !== 409) throw Error('OneDrive could not create the receipts folder (' + created.status + ').');
  }

  add.onclick = () => {
    const dialog = node('dialog', '', 'operation-dialog');
    const form = node('form', '', 'operation-form');
    form.append(node('h2', 'Add UPS receipt'));
    const fields = {};
    for (const [key, label, type] of [
      ['reference', 'Reference or contents (optional)', 'text'],
      ['tracking', 'UPS tracking number', 'text'],
      ['dropoff', 'Drop-off date and local time', 'datetime-local'],
      ['image', 'Receipt photo', 'file']
    ]) {
      const wrapper = node('label', label);
      const input = node('input');
      input.type = type;
      input.required = key !== 'reference';
      if (key === 'image') input.accept = 'image/jpeg,image/png,image/webp';
      if (key === 'reference') input.maxLength = 120;
      if (key === 'tracking') input.autocapitalize = 'characters';
      wrapper.append(input);
      form.append(wrapper);
      fields[key] = input;
    }
    const message = node('p', '');
    message.setAttribute('role', 'status');
    const cancel = node('button', 'Cancel');
    cancel.type = 'button';
    cancel.onclick = () => dialog.close();
    const save = node('button', 'Save receipt', 'primary');
    save.type = 'submit';
    form.append(message, cancel, save);
    form.onsubmit = async event => {
      event.preventDefault();
      save.disabled = true;
      try {
        const tracking = fields.tracking.value.replace(/\s/g, '').toUpperCase();
        if (!trackingPattern.test(tracking)) throw Error('Enter the 18-character UPS tracking number beginning with 1Z.');
        const photo = fields.image.files[0];
        if (!photo || photo.size > 8 * 1024 * 1024) throw Error('Choose a receipt image up to 8 MB.');
        const token = await getToken(true);
        const image = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(Error('The receipt image could not be read.'));
          reader.readAsDataURL(photo);
        });
        if (!imagePattern.test(image)) throw Error('Choose a JPEG, PNG or WebP receipt image.');
        await ensureFolder(token);
        const body = {tracking, dropoff: fields.dropoff.value, reference: fields.reference.value.trim(), image, savedAt: new Date().toISOString()};
        const response = await request(endpoint + '/' + tracking + '.json:/content?%40microsoft.graph.conflictBehavior=fail', token, {
          method: 'PUT',
          headers: {'Content-Type': 'application/json', 'If-None-Match': '*'},
          body: JSON.stringify(body)
        });
        if (response.status === 409 || response.status === 412) throw Error('A receipt with this tracking number already exists.');
        if (!response.ok) throw Error('OneDrive could not save the receipt (' + response.status + ').');
        dialog.close();
        await load();
      } catch (error) {
        message.textContent = error.message;
      } finally {
        save.disabled = false;
      }
    };
    dialog.append(form);
    view.append(dialog);
    dialog.onclose = () => dialog.remove();
    dialog.showModal();
  };

  search.oninput = draw;
  refresh.onclick = load;
  await load();
}
