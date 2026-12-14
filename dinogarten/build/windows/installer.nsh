!ifdef BUILD_UNINSTALLER
  # Remove shortcuts made by the finish page or older versions on uninstall.
  !undef DO_NOT_CREATE_DESKTOP_SHORTCUT
!else
  !macro customInstallMode
    StrCpy $isForceCurrentInstall "1"
  !macroend

  !macro customWelcomePage
    !define MUI_WELCOMEPAGE_TITLE "Welcome to Dinogarten"
    !define MUI_WELCOMEPAGE_TEXT "Dinogarten is a free dinosaur learning game for young explorers. It works offline after setup.$\r$\n$\r$\nSelect Next to install it for this Windows account."
    !insertmacro MUI_PAGE_WELCOME
  !macroend

  !macro customPageAfterChangeDir
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW DinogartenInstallProgress
    Function DinogartenInstallProgress
      !insertmacro MUI_HEADER_TEXT "Installing Dinogarten" "Getting the game ready to play offline."
    FunctionEnd
  !macroend

  !macro customFinishPage
    Function DinogartenStartApp
      StrCpy $1 ""
      ${if} ${isUpdated}
        StrCpy $1 "--updated"
      ${endif}
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    FunctionEnd

    Function DinogartenCreateDesktopShortcut
      ${ifNot} ${isNoDesktopShortcut}
      ${andIfNot} ${FileExists} "$newDesktopLink"
        ClearErrors
        CreateShortCut "$newDesktopLink" "$appExe" "" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
        ${if} ${Errors}
          MessageBox MB_OK|MB_ICONINFORMATION "Windows couldn't create a desktop shortcut. You can still open Dinogarten from the Start menu."
        ${else}
          WinShell::SetLnkAUMI "$newDesktopLink" "${APP_ID}"
        ${endif}
      ${endif}
    FunctionEnd

    !define MUI_FINISHPAGE_TITLE "Dinogarten is ready to play!"
    !define MUI_FINISHPAGE_TEXT "Find Dinogarten in the Start menu.$\r$\n$\r$\nAfter setup, you can move the setup file you downloaded to the Recycle Bin."
    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_TEXT "Open Dinogarten now"
    !define MUI_FINISHPAGE_RUN_NOTCHECKED
    !define MUI_FINISHPAGE_RUN_FUNCTION DinogartenStartApp
    !define MUI_FINISHPAGE_SHOWREADME
    !define MUI_FINISHPAGE_SHOWREADME_TEXT "Create a desktop shortcut"
    !define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
    !define MUI_FINISHPAGE_SHOWREADME_FUNCTION DinogartenCreateDesktopShortcut
    !insertmacro MUI_PAGE_FINISH
  !macroend
!endif
