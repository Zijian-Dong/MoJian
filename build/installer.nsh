!macro customInstall
  ; The app can be installed into a custom folder that already carries a low
  ; integrity label (sandboxed workspaces, download staging folders, etc.).
  ; Files inheriting that label cannot later uninstall themselves. Promote the
  ; installed tree to medium integrity so shortcuts, the app and its
  ; uninstaller run with normal per-user permissions.
  nsExec::ExecToLog '"$SYSDIR\icacls.exe" "$INSTDIR" /setintegritylevel "(OI)(CI)Medium" /T /C /Q'
  Pop $0
!macroend
