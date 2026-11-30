#!/usr/bin/env ruby
# frozen_string_literal: true
# encoding: UTF-8
# 대만 초등 1학년 교과서 본문(88문장) + 1학년 핵심 어휘 Google Cloud WaveNet 남·여 MP3 일괄 생성기

require 'net/http'
require 'uri'
require 'json'
require 'base64'
require 'fileutils'
require 'thread'

API_KEY = (ENV['GOOGLE_TTS_API_KEY'] || '').strip
if API_KEY.empty?
  warn '❌ GOOGLE_TTS_API_KEY 환경변수가 필요합니다.'
  exit 1
end

ROOT = File.expand_path('..', __dir__)
PASSAGES_JS = File.join(ROOT, 'js/data/textbookPassages.js')
TEXTBOOK_JS = File.join(ROOT, 'js/data/textbookData.js')
AUDIO_ROOT = File.join(ROOT, 'audio')
MAP_JS = File.join(ROOT, 'js/data/textbookAudioMap.js')

VOICES = {
  'f' => 'cmn-TW-Wavenet-A',
  'm' => 'cmn-TW-Wavenet-B'
}.freeze

audio_map = {}
tasks = []

# 1) 1학년 창작 본문 88문장 추출
passages_src = File.read(PASSAGES_JS, encoding: 'UTF-8')
p_idx = 0
passages_src.scan(/\{\s*zh:\s*'([^']+)'/) do |(zh)|
  text = zh.strip
  next if text.empty? || audio_map.key?(text)
  p_idx += 1
  aid = format('tp_%03d', p_idx)
  audio_map[text] = aid
  VOICES.each do |g, voice_name|
    tasks << { text: text, voice: voice_name, rate: 0.84, out: File.join(AUDIO_ROOT, g, "#{aid}.mp3") }
  end
end

# 2) 1학년 전 단원 대표 어휘(2글자 이상) 추출
tb_src = File.read(TEXTBOOK_JS, encoding: 'UTF-8')
if (m = tb_src.match(/export const TEXTBOOK_LESSONS = (\{.*\});/m))
  tb_data = JSON.parse(m[1])
  w_idx = 0
  %w[k n h].each do |pub|
    (tb_data[pub] || []).select { |l| l['g'] == 1 }.each do |les|
      (les['c'] || []).each do |item|
        word = item[2].to_s.strip
        next if word.length < 2 || audio_map.key?(word)
        w_idx += 1
        aid = format('tw_%03d', w_idx)
        audio_map[word] = aid
        VOICES.each do |g, voice_name|
          tasks << { text: word, voice: voice_name, rate: 0.80, out: File.join(AUDIO_ROOT, g, "#{aid}.mp3") }
        end
      end
    end
  end
end

FileUtils.mkdir_p(File.join(AUDIO_ROOT, 'f'))
FileUtils.mkdir_p(File.join(AUDIO_ROOT, 'm'))

pending = tasks.reject { |t| File.exist?(t[:out]) && File.size(t[:out]) > 400 }
puts "🎙️ 교과서 1학년 본문·어휘 총 #{audio_map.size}개 항목 × 남·여 = #{tasks.size}개 MP3 (생성 예정: #{pending.size}개)"

uri = URI("https://texttospeech.googleapis.com/v1/text:synthesize?key=#{API_KEY}")
queue = Queue.new
pending.each { |t| queue << t }

mutex = Mutex.new
done = 0
failed = []
started_at = Time.now

workers = Array.new(8) do
  Thread.new do
    Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: 15, read_timeout: 30) do |http|
      loop do
        task = begin
          queue.pop(true)
        rescue ThreadError
          break
        end
        begin
          body = {
            input: { text: task[:text] },
            voice: { languageCode: 'cmn-TW', name: task[:voice] },
            audioConfig: { audioEncoding: 'MP3', speakingRate: task[:rate], pitch: 0.0 }
          }
          ok = false
          4.times do |attempt|
            req = Net::HTTP::Post.new(uri.request_uri)
            req['Content-Type'] = 'application/json; charset=utf-8'
            req.body = JSON.generate(body)
            res = http.request(req)
            if res.code.to_i == 200
              mp3 = Base64.decode64(JSON.parse(res.body)['audioContent'].to_s)
              raise 'Empty MP3' if mp3.bytesize < 300
              File.binwrite(task[:out], mp3)
              ok = true
              break
            elsif res.code.to_i == 429 || res.code.to_i >= 500
              sleep(0.6 * (attempt + 1))
            else
              raise "HTTP #{res.code}: #{res.body[0, 260]}"
            end
          end
          raise 'Failed after retries' unless ok
          mutex.synchronize do
            done += 1
            puts "  ✅ #{done}/#{pending.size} (#{(Time.now - started_at).round(1)}초)" if (done % 50).zero? || done == pending.size
          end
        rescue StandardError => e
          mutex.synchronize do
            failed << [task[:out], e.message]
            warn "  ⚠️ 실패 (#{File.basename(task[:out])}): #{e.message}"
          end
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

if failed.empty?
  map_js = "// 대만 초등 1학년 교과서 본문(88문장) 및 핵심 어휘 AI MP3 매핑 테이블\n" \
           "export const TEXTBOOK_AUDIO_MAP = #{JSON.generate(audio_map)};\n"
  File.write(MAP_JS, map_js, encoding: 'UTF-8')
  puts "🏁 완료! 성공: #{done}개 / 실패: 0개 | 매핑 파일 저장: #{MAP_JS}"
  exit 0
else
  warn "❌ 실패 #{failed.size}건 발생"
  exit 1
end
