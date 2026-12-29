const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// oneuldo-release-signing';

// Play 업로드 키 정보(키 파일 경로·비밀번호)는 저장소 밖 properties 파일에서 읽는다.
// 그 파일 경로는 git에서 제외된 .env.local의 ONEULDO_SIGNING_PROPERTIES로 지정한다.
// 경로가 없거나 파일이 없으면 ~/.gradle/gradle.properties 등 Gradle 속성을 찾고,
// 그것도 없으면 기존처럼 debug 키로 서명해 로컬 release 빌드가 계속 동작하게 한다.
function toGroovyString(value) {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function buildSigningConfig(propertiesPath) {
  const fileExpression = propertiesPath ? `file(${toGroovyString(propertiesPath)})` : 'null';
  return `
        ${MARKER}
        def oneuldoSigningFile = ${fileExpression}
        def oneuldoSigning = new Properties()
        if (oneuldoSigningFile != null && oneuldoSigningFile.exists()) {
            oneuldoSigningFile.withReader('UTF-8') { oneuldoSigning.load(it) }
        }
        def oneuldoSigningValue = { String key -> oneuldoSigning.getProperty(key) ?: findProperty(key) }
        if (oneuldoSigningValue('ONEULDO_UPLOAD_STORE_FILE')) {
            release {
                storeFile file(oneuldoSigningValue('ONEULDO_UPLOAD_STORE_FILE'))
                storePassword oneuldoSigningValue('ONEULDO_UPLOAD_STORE_PASSWORD')
                keyAlias oneuldoSigningValue('ONEULDO_UPLOAD_KEY_ALIAS')
                keyPassword oneuldoSigningValue('ONEULDO_UPLOAD_KEY_PASSWORD')
            }
        }`;
}

function addReleaseSigning(buildGradle, propertiesPath) {
  if (buildGradle.includes(MARKER)) {
    return buildGradle;
  }

  const signingConfigsAnchor = /signingConfigs\s*\{/;
  if (!signingConfigsAnchor.test(buildGradle)) {
    throw new Error('with-release-signing: signingConfigs block not found in app/build.gradle.');
  }
  let result = buildGradle.replace(
    signingConfigsAnchor,
    (match) => `${match}${buildSigningConfig(propertiesPath)}`,
  );

  const releaseSigningLine = /(release\s*\{[^}]*?)signingConfig signingConfigs\.debug/;
  if (!releaseSigningLine.test(result)) {
    throw new Error('with-release-signing: release signingConfig line not found in app/build.gradle.');
  }
  result = result.replace(
    releaseSigningLine,
    "$1signingConfig signingConfigs.findByName('release') ?: signingConfigs.debug",
  );

  return result;
}

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (gradleConfig) => {
    if (gradleConfig.modResults.language !== 'groovy') {
      throw new Error('with-release-signing: only Groovy build.gradle is supported.');
    }
    gradleConfig.modResults.contents = addReleaseSigning(
      gradleConfig.modResults.contents,
      process.env.ONEULDO_SIGNING_PROPERTIES,
    );
    return gradleConfig;
  });
}

module.exports = withReleaseSigning;
module.exports.addReleaseSigning = addReleaseSigning;
