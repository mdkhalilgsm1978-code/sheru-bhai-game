# Sheru Bhai v1.7.0 publish notes (browser steps)

## 1. Workflow edit (repo web editor, .github/workflows/release.yml)
Replace the "Fixed signing key" step + Build APK step with ONE step BEFORE Build APK:

```yaml
      - name: Explicit signing config (fixed keystore)
        run: |
          python3 - <<'PY'
          import pathlib
          p = pathlib.Path('android/app/build.gradle')
          s = p.read_text()
          block = """
              signingConfigs {
                  debug {
                      storeFile file('../../signing/debug.keystore')
                      storePassword 'android'
                      keyAlias 'androiddebugkey'
                      keyPassword 'android'
                      storeType 'JKS'
                  }
              }
          """
          if 'signingConfigs' not in s:
              s = s.replace('android {', 'android {' + block, 1)
              # ensure debug buildType uses it (Capacitor template has buildTypes { release {...} })
              if 'signingConfig signingConfigs.debug' not in s:
                  s = s.replace('buildTypes {', 'buildTypes {\n        debug {\n            signingConfig signingConfigs.debug\n        }', 1)
              p.write_text(s)
          print(p.read_text())
          PY
      - name: Build APK
        run: cd android && ./gradlew assembleDebug --stacktrace
```
Path check: android/app/build.gradle -> ../../ = repo root -> signing/debug.keystore. Correct.
After build, verify APK cert SHA-256 == D9:BD:0A:9A:45:12:0B:A2:E4:E3:E9:BC:D1:DE:96:53:58:EE:21:02:7A:6B:79:22:4D:85:EC:01:95:CA:53:CB
(apksigner verify --print-certs on runner, or download + check). If cert differs, DO NOT release.

## 2. Firestore rules (Firebase console sheru-bhai-9d1e8)
Publish updated firestore.rules from repo (adds recovery/{code}). Without it,
recovery mirror writes fail silently and Restore Account cannot read.

## 3. Optional progress rescue BEFORE user uninstalls v1.6.1
v1.6.1 progress lives in players/{uid} (username SheruFan5986, ~24,033 coins).
In Firebase console Firestore: find that players doc, read its deviceId,
create recovery/{deviceId} with the SAME fields. Then after installing v1.7.0
user pastes that deviceId as recovery code in Profile > Restore Account.
Without this, the one-time uninstall resets progress (anonymous uid +
deviceId are in app data and are deleted).

## 4. User message must include
- ONE last uninstall needed (v1.5/v1.6.1 signatures differed); from v1.7.0
  updates install over the old app forever (fixed key).
- Save the Recovery code from Profile after install.
- Settings now shows "Ads: ..." status line — ask for screenshot if ads
  still not ready; it will show exact error.
