require 'json'

Pod::Spec.new do |s|
  s.name           = 'NovceptAudio'
  s.version        = '1.0.0'
  s.summary        = 'Native iOS AVAudioEngine DSP (Reverb, 10-Band EQ, Varispeed, Lock Screen) for Novcept'
  s.description    = 'Real-time AVAudioEngine audio player with AVAudioUnitReverb, AVAudioUnitEQ, AVAudioUnitVarispeed, AVAudioUnitTimePitch, and MediaPlayer Lock Screen integration.'
  s.license        = 'MIT'
  s.author         = 'Elcan Safarli'
  s.homepage       = 'https://novcept.com'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'MediaPlayer'

  s.source_files = '**/*.{h,m,swift}'
end
