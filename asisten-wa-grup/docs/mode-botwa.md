# Mode `botwa`: numpang nomor WA Botwa

Pakai ini kalau Alam memutuskan bot grup TIDAK punya nomor sendiri.

Kelebihan: tidak perlu nomor & HP baru. Kekurangan: server Baileys Botwa (yang melayani customer) harus diubah dan di-redeploy, dan kalau server itu bermasalah, CS dan bot grup mati bersamaan. Beban/risiko blokir nomor juga ditanggung nomor CS.

## Yang perlu diubah di server Baileys Botwa (VPS)
Kode lengkapnya ada di PR #3 repo `jufrihasanto8-beep/Botwa`, file `baileys-server/index.js`:
- `processIncoming` meneruskan pesan `@g.us` ke `processGroupIncoming` (sekarang pesan grup dibuang).
- `processGroupIncoming` hanya meneruskan pesan yang mention bot / reply ke bot / diawali kata pemicu, lalu POST ke `GROUP_WEBHOOK_URL`.
- Env VPS: `GROUP_BOT_ENABLED=1`, `GROUP_WEBHOOK_URL=http://<server-asisten>:3100/webhook/group`, `GROUP_BOT_KEYWORDS=bot,adsy`.

Cukup ambil bagian server Baileys itu saja; bagian Vercel di PR #3 (`api/_lib/group-bot.js`, tabel `group_bot_*`) TIDAK dipakai lagi karena logikanya sudah pindah ke project ini.

## Di project ini
```
WA_MODE=botwa
HTTP_PORT=3100
BOTWA_BAILEYS_URL=http://<ip-vps-botwa>:3000
BOTWA_WEBHOOK_SECRET=<sama dengan WEBHOOK_SECRET di server Baileys>
BOTWA_SESSION_ID=<session id nomor Botwa yang ada di grup>
```
Kalau asisten jalan di VPS yang sama, `BOTWA_BAILEYS_URL=http://127.0.0.1:3000` dan port 3100 tidak perlu dibuka ke internet.
