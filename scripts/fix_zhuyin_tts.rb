#!/usr/bin/env ruby
# frozen_string_literal: true
# encoding: UTF-8
# 대만 교육부 표준 주음부호 37자(전부 1성 陰平 호독음) Google Cloud TTS SSML 재생성기

require 'net/http'
require 'uri'
require 'json'
require 'base64'

API_KEY = (ENV['GOOGLE_TTS_API_KEY'] || '').strip
raise 'GOOGLE_TTS_API_KEY required' if API_KEY.empty?

ROOT = File.expand_path('..', __dir__)
AUDIO_ROOT = File.join(ROOT, 'audio')

VOICES = {
  'f' => 'cmn-TW-Wavenet-A',
  'm' => 'cmn-TW-Wavenet-B'
}.freeze

# [주음, 대표글자, 정확한 1성 병음(SSML pinyin)]
ZHUYIN_MOE_37 = [
  ['ㄅ', '玻', 'bo1'],  ['ㄆ', '坡', 'po1'],  ['ㄇ', '摸', 'mo1'],  ['ㄈ', '佛', 'fo1'],
  ['ㄉ', '得', 'de1'],  ['ㄊ', '特', 'te1'],  ['ㄋ', '訥', 'ne1'],  ['ㄌ', '勒', 'le1'],
  ['ㄍ', '哥', 'ge1'],  ['ㄎ', '科', 'ke1'],  ['ㄏ', '喝', 'he1'],
  ['ㄐ', '基', 'ji1'],  ['ㄑ', '欺', 'qi1'],  ['ㄒ', '希', 'xi1'],
  ['ㄓ', '知', 'zhi1'], ['ㄔ', '蚩', 'chi1'], ['ㄕ', '詩', 'shi1'], ['ㄖ', '日', 'ri1'],
  ['ㄗ', '資', 'zi1'],  ['ㄘ', '雌', 'ci1'],  ['ㄙ', '思', 'si1'],
  ['ㄧ', '衣', 'yi1'],  ['ㄨ', '屋', 'wu1'],  ['ㄩ', '迂', 'yu1'],
  ['ㄚ', '啊', 'a1'],   ['ㄛ', '喔', 'o1'],   ['ㄜ', '痾', 'e1'],   ['ㄝ', '欸', 'eh1'],
  ['ㄞ', '哀', 'ai1'],  ['ㄟ', '欸', 'ei1'],  ['ㄠ', '凹', 'ao1'],  ['ㄡ', '歐', 'ou1'],
  ['ㄢ', '安', 'an1'],  ['ㄣ', '恩', 'en1'],  ['ㄤ', '骯', 'ang1'], ['ㄥ', '鞥', 'eng1'],
  ['ㄦ', '兒', 'er1']
].freeze

uri = URI("https://texttospeech.googleapis.com/v1/text:synthesize?key=#{API_KEY}")
done = 0

Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: 15, read_timeout: 30) do |http|
  ZHUYIN_MOE_37.each do |sym, ch, py|
    hex = format('u%04x', sym.ord)
    ssml = "<speak><phoneme alphabet=\"pinyin\" ph=\"#{py}\">#{ch}</phoneme></speak>"

    VOICES.each do |g, voice_name|
      body = {
        input: { ssml: ssml },
        voice: { languageCode: 'cmn-TW', name: voice_name },
        audioConfig: { audioEncoding: 'MP3', speakingRate: 0.78, pitch: 0.0 }
      }
      req = Net::HTTP::Post.new(uri.request_uri)
      req['Content-Type'] = 'application/json; charset=utf-8'
      req.body = JSON.generate(body)
      res = http.request(req)
      if res.code.to_i != 200
        # 만약 eh1이 미지원이면 순수 欸(text) 폴백
        if py == 'eh1'
          body[:input] = { text: '欸' }
          req.body = JSON.generate(body)
          res = http.request(req)
        end
        raise "HTTP #{res.code} for #{sym} (#{py}): #{res.body[0, 200]}" if res.code.to_i != 200
      end
      mp3 = Base64.decode64(JSON.parse(res.body)['audioContent'].to_s)
      File.binwrite(File.join(AUDIO_ROOT, g, "#{hex}.mp3"), mp3)
      done += 1
    end
  end
end

puts "✅ 주음부호 37자 × 남·여 = #{done}개 1성 표준 MP3 재생성 완료!"
