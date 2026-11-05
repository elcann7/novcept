Pod::Spec.new do |s|
  s.name           = 'EchoAudio'
  s.version        = '1.0.0'
  s.summary        = 'Echo audio engine'
  s.description    = 'AVAudioEngine player with time pitch, reverb and lock screen controls'
  s.author         = 'Echo'
  s.homepage       = 'https://github.com/elcann7'
  s.license        = 'MIT'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
