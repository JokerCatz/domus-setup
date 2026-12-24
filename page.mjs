import { buildConfig, chunks, newKey } from './setup.mjs';

const SERVICE = 'd0305e70-0001-4a7b-9c1d-6f6d75730001';
const WRITE = 'd0305e70-0002-4a7b-9c1d-6f6d75730001';
const STATUS = 'd0305e70-0003-4a7b-9c1d-6f6d75730001';

const $ = (id) => document.getElementById(id);
const say = (text, kind = '') => { $('result').textContent = text; $('result').className = kind; };

$('dhcp').addEventListener('change', () => { $('fixed').disabled = $('dhcp').checked; });
$('gen').addEventListener('click', () => { $('key').value = newKey(); say('已產生新金鑰：請先存到密碼管理器，節點要用同一把。'); });

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  let doc;
  try {
    doc = buildConfig(Object.fromEntries(['setup', 'key', 'name', 'chan', 'ip', 'mask', 'router']
      .map((id) => [id, $(id).value]).concat([['dhcp', $('dhcp').checked]])));
  } catch (err) {
    return say(err.message, 'bad');
  }
  if (!navigator.bluetooth) return say('這個瀏覽器不支援 Web Bluetooth，請用 Android 的 Chrome。', 'bad');
  $('send').disabled = true;
  let device;
  try {
    device = await navigator.bluetooth.requestDevice({ filters: [{ services: [SERVICE] }] });
    say('連線中…');
    const service = await (await device.gatt.connect()).getPrimaryService(SERVICE);
    const status = await service.getCharacteristic(STATUS);
    let answer = '';
    status.addEventListener('characteristicvaluechanged', () => { answer = new TextDecoder().decode(status.value); });
    await status.startNotifications(); // needs the encrypted link: the phone may ask to pair
    const write = await service.getCharacteristic(WRITE);
    say('傳送中…');
    for (const p of chunks(new TextEncoder().encode(doc), 180)) await write.writeValueWithResponse(p);
    for (let i = 0; i < 50 && !(answer === 'ok' || answer.startsWith('error:')); i++) await new Promise((r) => setTimeout(r, 100));
    if (answer === 'ok') say('完成。gateway 會重新開機進入運作。', 'good');
    else say(answer ? `gateway 拒絕：${answer.replace(/^error:/, '')}` : '沒有收到回覆，請看燈號。', 'bad');
  } catch (err) {
    say(err.name === 'NotFoundError' ? '沒有選擇設備。' : `失敗：${err.message}`, 'bad');
  } finally {
    $('send').disabled = false;
    if (device?.gatt.connected) device.gatt.disconnect();
  }
});
