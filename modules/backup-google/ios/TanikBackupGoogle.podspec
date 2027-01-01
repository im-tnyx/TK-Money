Pod::Spec.new do |s|
  s.name = 'TanikBackupGoogle'
  s.version = '0.1.0'
  s.summary = 'Development-only Google identity and bounded backup transport'
  s.description = s.summary
  s.license = { :type => 'UNLICENSED' }
  s.author = 'im-tnyx'
  s.homepage = 'https://github.com/im-tnyx/TK-Money'
  s.source = { :git => 'https://github.com/im-tnyx/TK-Money.git' }
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  # AppAuth 3.1 fixes cancellation/malformed-response crashes and is SPM-only.
  # Use RN 0.88's existing pod-target SPM bridge for BOTH SDKs; never mix duplicate Pod/SPM AppAuth copies.
  raise 'React Native Swift Package dependency bridge required' unless respond_to?(:spm_dependency, true)
  spm_dependency(s, url: 'https://github.com/google/GoogleSignIn-iOS.git',
    requirement: { kind: 'exactVersion', version: '10.1.0' }, products: ['GoogleSignIn'])
  spm_dependency(s, url: 'https://github.com/openid/AppAuth-iOS.git',
    requirement: { kind: 'exactVersion', version: '3.1.0' }, products: ['AppAuth'])
  s.source_files = '**/*.{h,m,swift}'
  s.frameworks = 'Security', 'UIKit'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
