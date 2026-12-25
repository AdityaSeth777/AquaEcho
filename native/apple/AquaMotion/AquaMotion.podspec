Pod::Spec.new do |s|
  s.name         = 'AquaMotion'
  s.version      = '1.0.0'
  s.summary      = 'Swim detection, cues and records, shared by the iPhone and Apple Watch apps.'
  s.homepage     = 'https://github.com/AdityaSeth777/AquaEcho'
  s.license      = 'MIT'
  s.author       = 'AquaEcho'
  s.source       = { git: 'https://github.com/AdityaSeth777/AquaEcho.git' }
  s.platforms    = { ios: '16.4', watchos: '10.0' }
  s.swift_version = '5.9'
  s.source_files = 'Sources/AquaMotion/**/*.swift'
end
