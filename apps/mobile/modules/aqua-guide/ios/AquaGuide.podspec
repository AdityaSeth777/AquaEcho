Pod::Spec.new do |s|
  s.name         = 'AquaGuide'
  s.version      = '1.0.0'
  s.summary      = 'Live swim guidance for the AquaEcho phone app.'
  s.homepage     = 'https://github.com/AdityaSeth777/AquaEcho'
  s.license      = 'MIT'
  s.author       = 'AquaEcho'
  s.source       = { git: 'https://github.com/AdityaSeth777/AquaEcho.git' }
  s.platforms    = { ios: '16.4' }
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.dependency 'AquaMotion'
  s.source_files = '**/*.swift'
end
