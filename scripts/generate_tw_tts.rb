#!/usr/bin/env ruby
# frozen_string_literal: true
# 대만 표준 중국어(cmn-TW) AI 남·여 원어민 발음 일괄 생성기 (Google Cloud Text-to-Speech WaveNet)
# 사용법: GOOGLE_TTS_API_KEY="AIza..." ruby -EUTF-8 scripts/generate_tw_tts.rb

require 'net/http'
require 'uri'
require 'json'
require 'base64'
require 'fileutils'
require 'thread'

API_KEY = (ENV['GOOGLE_TTS_API_KEY'] || '').strip
if API_KEY.empty?
  warn '❌ GOOGLE_TTS_API_KEY 환경변수가 필요합니다.'
  warn '   예: GOOGLE_TTS_API_KEY="AIza..." ruby -EUTF-8 scripts/generate_tw_tts.rb'
  exit 1
end

ROOT = File.expand_path('..', __dir__)
HANZI_FILE = File.join(ROOT, 'js/data/hanziData.js')
CHUNK_FILE = File.join(ROOT, 'js/data/chunkData.js')
AUDIO_ROOT = File.join(ROOT, 'audio')

VOICES = {
  'f' => { name: 'cmn-TW-Wavenet-A', label: '대만 여자 (Wavenet-A)' },
  'm' => { name: 'cmn-TW-Wavenet-B', label: '대만 남자 (Wavenet-B)' }
}.freeze

ZHUYIN_READING_MAP = {
  'ㄅ' => '玻', 'ㄆ' => '坡', 'ㄇ' => '摸', 'ㄈ' => '佛',
  'ㄉ' => '得', 'ㄊ' => '特', 'ㄋ' => '訥', 'ㄌ' => '勒',
  'ㄍ' => '哥', 'ㄎ' => '科', 'ㄏ' => '喝',
  'ㄐ' => '基', 'ㄑ' => '欺', 'ㄒ' => '希',
  'ㄓ' => '知', 'ㄔ' => '蚩', 'ㄕ' => '詩', 'ㄖ' => '日',
  'ㄗ' => '資', 'ㄘ' => '雌', 'ㄙ' => '思',
  'ㄧ' => '衣', 'ㄨ' => '屋', 'ㄩ' => '迂',
  'ㄚ' => '啊', 'ㄛ' => '喔', 'ㄜ' => '痾', 'ㄝ' => '耶',
  'ㄞ' => '哀', 'ㄟ' => '欸', 'ㄠ' => '熬', 'ㄡ' => '歐',
  'ㄢ' => '安', 'ㄣ' => '恩', 'ㄤ' => '骯', 'ㄥ' => '鞥', 'ㄦ' => '兒'
}.freeze

def hex_id(char)
  format('u%04x', char.ord)
end

def load_tasks
  tasks = []

  # 1) 주음부호 37자 (대만 표준 독음 글자로 생성)
  ZHUYIN_READING_MAP.each do |sym, reading_char|
    VOICES.each do |g, vcfg|
      tasks << {
        text: reading_char,
        voice: vcfg[:name],
        rate: 0.78,
        out: File.join(AUDIO_ROOT, g, "#{hex_id(sym)}.mp3")
      }
    end
  end

  # 2) 대만 초등 필수 한자 2,500자
  hanzi_src = File.read(HANZI_FILE, encoding: 'UTF-8')
  seen_chars = {}
  hanzi_src.scan(/^\s*\[\s*\d+,\s*"([^"]+)"/) do |(trad)|
    next if trad.nil? || trad.empty? || seen_chars[trad]
    seen_chars[trad] = true
    VOICES.each do |g, vcfg|
      tasks << {
        text: trad,
        voice: vcfg[:name],
        rate: 0.78,
        out: File.join(AUDIO_ROOT, g, "#{hex_id(trad)}.mp3")
      }
    end
  end

  # 3) 대만 실전 청크 100문장
  chunk_src = File.read(CHUNK_FILE, encoding: 'UTF-8')
  if (m = chunk_src.match(/export const TAIWAN_CHUNKS\s*=\s*(\[.*\]);/m))
    chunks = JSON.parse(m[1])
    chunks.each do |c|
      cid = c['id'].to_s
      trad = c['trad'].to_s
      next if cid.empty? || trad.empty?
      VOICES.each do |g, vcfg|
        tasks << {
          text: trad,
          voice: vcfg[:name],
          rate: 0.85,
          out: File.join(AUDIO_ROOT, g, "c_#{cid}.mp3")
        }
      end
    end
  end

  tasks
end

def synthesize_one(http, uri, task)
  body = {
    input: { text: task[:text] },
    voice: {
      languageCode: 'cmn-TW',
      name: task[:voice]
    },
    audioConfig: {
      audioEncoding: 'MP3',
      speakingRate: task[:rate],
      pitch: 0.0
    }
  }

  4.times do |attempt|
    req = Net::HTTP::Post.new(uri.request_uri)
    req['Content-Type'] = 'application/json; charset=utf-8'
    req.body = JSON.generate(body)

    res = http.request(req)
    if res.code.to_i == 200
      parsed = JSON.parse(res.body)
      mp3 = Base64.decode64(parsed['audioContent'].to_s)
      raise 'Empty MP3 response' if mp3.bytesize < 300
      File.binwrite(task[:out], mp3)
      return true
    elsif res.code.to_i == 429 || res.code.to_i >= 500
      sleep(0.6 * (attempt + 1))
    else
      raise "HTTP #{res.code}: #{res.body[0, 300]}"
    end
  end
  raise 'Failed after retries'
end

FileUtils.mkdir_p(File.join(AUDIO_ROOT, 'f'))
FileUtils.mkdir_p(File.join(AUDIO_ROOT, 'm'))

all_tasks = load_tasks
pending = all_tasks.reject { |t| File.exist?(t[:out]) && File.size(t[:out]) > 400 }

puts "🎙️ 총 대상: #{all_tasks.size}개 | 이미 완료: #{all_tasks.size - pending.size}개 | 생성 예정: #{pending.size}개"
exit 0 if pending.empty?

uri = URI("https://texttospeech.googleapis.com/v1/text:synthesize?key=#{API_KEY}")
queue = Queue.new
pending.each { |t| queue << t }

mutex = Mutex.new
done = 0
failed = []
started_at = Time.now

workers = Array.new(10) do
  Thread.new do
    Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: 15, read_timeout: 30) do |http|
      loop do
        task = begin
          queue.pop(true)
        rescue ThreadError
          break
        end

        begin
          synthesize_one(http, uri, task)
          mutex.synchronize do
            done += 1
            if (done % 100).zero? || done == pending.size
              elapsed = (Time.now - started_at).round(1)
              pct = ((done.to_f / pending.size) * 100).round(1)
              puts "  ✅ #{done}/#{pending.size} (#{pct}%) — #{elapsed}초 경과"
            end
          end
        rescue StandardError => e
          mutex.synchronize do
            failed << [task[:out], e.message]
            warn "  ⚠️ 실패 (#{File.basename(task[:out])}): #{e.message}"
          end
          # 치명적인 인증/권한 오류면 즉시 중단 안내
          if e.message.include?('HTTP 400') || e.message.include?('HTTP 403')
            mutex.synchronize { queue.clear }
            break
          end
        end
      end
    end
  end
end

workers.each(&:join)

elapsed = (Time.now - started_at).round(1)
puts "🏁 완료! 성공: #{done}개 / 실패: #{failed.size}개 (총 #{elapsed}초)"
exit(failed.empty? ? 0 : 1)
