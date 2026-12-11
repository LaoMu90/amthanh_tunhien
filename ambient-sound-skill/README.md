# Ambient Sound Generator Skill

Một **Agent Skill** độc lập (không cần cài thư viện ngoài, không cần API key) giúp AI agent hoặc người dùng dòng lệnh tạo file âm thanh **WAV Stereo 16-bit PCM** cho các không gian thiên nhiên:

- Tiếng mưa nền & hạt mưa rơi gần
- Tiếng sấm rền xa
- Tiếng nước suối chảy róc rách
- Tiếng gió thổi
- Tiếng sóng biển vỗ bờ
- Tiếng bếp lửa cháy lách tách

Hỗ trợ **lặp liền mạch (seamless loop)** bằng đường cong đồng năng lượng để phát lặp vô hạn không tiếng ngắt nối.

## Cấu trúc thư mục

```text
ambient-sound-skill/
├── SKILL.md                     # Đặc tả Skill chuẩn cho AI Agent
├── README.md                    # Hướng dẫn sử dụng
└── scripts/
    └── generate-ambient.mjs     # Script Node.js tổng hợp WAV (0 dependencies)
```

## Cách cài đặt cho AI Agent (từ GitHub)

Đẩy thư mục này lên một repository GitHub của bạn, sau đó sao chép vào thư mục skills của AI agent bạn đang dùng (ví dụ `.claude/skills/ambient-sound-generator/`, `.agents/skills/ambient-sound-generator/`, v.v.).

## Chạy trực tiếp bằng dòng lệnh (Node.js 18+)

```bash
# Tạo file mưa đêm 60 giây lặp liền mạch
node scripts/generate-ambient.mjs --preset night-rain --duration 60 --loop --output mua-dem-60s.wav

# Tạo file mưa kết hợp bếp lửa 2 phút chuẩn 48 kHz
node scripts/generate-ambient.mjs --preset rain-fireplace --duration 120 --rate 48000 --loop --output mua-bep-lua.wav

# Tự phối suối chảy + gió + sóng biển
node scripts/generate-ambient.mjs --stream 80 --wind 35 --ocean 45 --duration 30 --loop --output thien-nhien.wav

# Xem toàn bộ tùy chọn
node scripts/generate-ambient.mjs --help
```
