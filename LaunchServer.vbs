Set WshShell = CreateObject("WScript.Shell")
' 💡 يشتغل 0 (مخفي) في الإقلاع، والسيرفر هو اللي هيفتحه 1 (ظاهر) فوراً أول ما تدوس على زرار السحب!
WshShell.Run "SystemServer.bat", 0, False
