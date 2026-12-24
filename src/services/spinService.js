const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://yzicykmgyconiqerveeu.supabase.co';
const SUPABASE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_H2NNmTRK6VtklNJc867c2Q_e9umzRXu';

async function callRpc(fnName, body = {}) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Không kết nối được máy chủ nhận quà. Vui lòng thử lại.');
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const code = data?.code || '';
    const msg = data?.message || '';

    if (code === 'PGRST202') {
      const err = new Error(
        'Chưa tạo bảng & hàm trên Supabase. Hãy chạy file supabase/schema.sql trong Supabase SQL Editor.'
      );
      err.code = 'SCHEMA_MISSING';
      throw err;
    }

    if (msg.includes('NAME_REQUIRED')) {
      throw new Error('Vui lòng nhập tên của bạn để nhận quà.');
    }

    throw new Error('Không kết nối được máy chủ nhận quà. Vui lòng thử lại.');
  }

  return data;
}

export function getSpinStatus() {
  return callRpc('get_spin_status');
}

export function spinWheelRemote() {
  return callRpc('spin_wheel');
}

export function claimPrizeRemote(playerName) {
  return callRpc('claim_spin_prize', { p_player_name: playerName });
}
