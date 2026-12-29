Pod::Spec.new do |s|
  s.name = 'PantryNative'
  s.version = '1.0.5'
  s.summary = 'Pantry Passport iPhone parts'
  s.license = 'UNLICENSED'
  s.homepage = 'https://codywang1-boop.github.io/pantry-passport/'
  s.author = 'Little SeaWave Studio'
  s.source = { :git => 'https://github.com/codywang1-boop/pantry-passport.git', :tag => s.version.to_s }
  s.source_files = 'ios/Sources/**/*.swift'
  s.ios.deployment_target = '14.0'
  s.frameworks = 'AVFoundation', 'StoreKit', 'UIKit'
  s.dependency 'Capacitor'
  s.swift_version = '5.9'
end
