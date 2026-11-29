; Dev has a separate product identity and uninstaller. Its managed files must
; not share an installation directory with stable Math3D: removing either app
; would remove resources needed by the other and leave a stale uninstall entry.
; The assisted Dev installer does not offer a directory picker. This check also
; rejects a silent /D override into a stable or portable Math3D directory.
!macro customInit
  ${If} ${FileExists} "$INSTDIR\Math3D.exe"
    IfSilent +2
    MessageBox MB_OK|MB_ICONSTOP "Math3D Dev needs its own installation directory. Install stable Math3D separately."
    SetErrorLevel 2
    Abort
  ${EndIf}
!macroend
