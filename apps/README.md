# Apps and compatibility

| App | What to expect |
| --- | --- |
| [Calculator](calculator) | Graphs can open at a different scale. Exchange rates come from the European Central Bank. |
| [Camera](camera) | Document and whiteboard modes require a rear camera with focus controls. |
| [Clock](clock) | To Do and Spotify open separately. Focus sessions don’t enable Windows Focus. |
| [File Explorer](explorer) | Direct calls to `explorer.exe` still open Windows Explorer. Folder views are saved separately. Pin to Start is unavailable. |
| [Media Player](mediaplayer) | Seeking can lag on low-frame-rate video. Long-press gestures differ. With permission, artwork lookup sends artist and album names to MusicBrainz. |
| [Notepad](notepad) | Copilot writing tools are unavailable. |
| [Photos](photos) | Albums and favorites stay local. The editor lacks Lighting and Background. Some formats need extra Windows codecs. |
| [Search](search) | The panel follows the Windows Search preview. Result order can differ. The Web tab can send queries to Bing for suggestions. |
| [Snipping Tool](snippingtool) | Text actions use installed OCR languages. Table detection can differ. The pen has a fixed width. |
| [Sound Recorder](soundrecorder) | Importing an audio file copies it to the recordings folder. |
| [Task Manager](taskmgr) | Background processes can appear in different groups. |

## Files and settings

The [indexer](indexer) tracks names on local drives. Each account stores its text and metadata index in `%LOCALAPPDATA%\WinBlood\Index`. Explorer can use Windows Search for other locations and queries. Cloud-only files can appear by name before their contents are available.

[Setup](setup) installs program files for all users. Each user selects apps separately. For Store apps, setup backs up the app data and unregisters the original for that account. If a Store update brings back an original app, reopen setup to review your selection.

When you switch back, setup keeps any file associations you changed after installation.
