# Browser Storage

The web app keeps each budget file in the browser’s private file system ([OPFS](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system)) using SQLite’s own WebAssembly build. Earlier versions stored budgets as blocks in IndexedDB through a compatibility layer (absurd-sql) that needed `SharedArrayBuffer`. The new storage is faster, uses less memory, and no longer needs the cross-origin isolation headers described in [Enabling SharedArrayBuffer Access](./shared-array-buffer.md).

## Existing Budgets

A budget is moved to the new storage the first time it is opened after updating. The loading screen shows the progress. The old copy is deleted only after the contents of the moved budget have been checked against it. Budgets synced with a server are unaffected either way: the server keeps its own copy.

The exception is a browser where the new storage was tried before this update and turned off again. That browser stays on the previous engine, and its budgets stay where they are, until you tick **Browser storage engine** under **Settings → Advanced**.

If a budget cannot be moved, nothing is deleted and Actual tells you so. Opening the budget again tries once more. While no other budget in the browser uses the new storage yet, the message also offers **Go back to previous storage**. This goes back to the previous engine, as described under [Going Back to the Previous Engine](#going-back-to-the-previous-engine), and tries to open the budget the way it was opened before. If the budget does not open by itself, pick it from the list of files. If it cannot be opened on the previous storage either, the copy in this browser may be damaged: download the budget again from your sync server, or [restore it from a backup](../backup-restore/restore.md).

## Browser Requirements

Chrome and Edge 108, Firefox 111 and Safari 16.4 or later, served over HTTPS or from `localhost`.

Browsers without private file system access (older versions, private browsing in Safari) fall back to keeping the database in memory and saving the whole of it to IndexedDB after each change. Actual shows a warning icon in the title bar when this is the case. It works, but budgets open more slowly, and with a large budget each change takes longer to save.

In a private or incognito window, the browser deletes everything Actual stored when the window is closed, whichever storage is in use. A budget that is not synced with a server is deleted with it, so sync it or export it (**Settings → Export data**) before you close the window.

## When the Browser Blocks the Private File System

A browser can stop letting Actual use its private file system although a budget is already stored there. The budget is still on your device, but Actual cannot reach it. Opening it then shows a message that starts with:

> This browser is not letting Actual use its private file system

Nothing is deleted when this happens. Where the browser gave a reason, the message ends with it. Include that reason if you [report the problem](#reporting-problems).

To get the budget back:

1. Close every Actual tab and restart the browser. The budget opens again as soon as the browser allows it.
2. If it still does not open and the budget is synced with a server, go to the list of files, open the menu next to the budget and choose **Delete**, then **Delete file locally**. Actual explains that it cannot reach this copy and offers **Remove from this device**. Select it.
3. The file is now listed as available for download. Download it to carry on with everything that was synced.

:::caution
Removing the copy from your device loses any changes made on that device that were never synced.
:::

A budget that is not on a server is left as it is, because the copy Actual cannot reach is the only one. It stays in the list until the browser lets Actual use its private file system again. If that does not happen, you can still get the budget out by hand.

### Recovering a Budget That Is Not on a Server

The budget is still a file on your computer, inside the browser's own folder. As a last resort you can copy it out of there and import it into Actual. This takes a few commands in a terminal. They only read the browser's files and do not change them.

These steps cover Firefox and Chromium-based browsers such as Chrome, Edge and Brave.

1. Find the folder the browser keeps the budgets in.
   - **Firefox:** enter `about:profiles` in the address bar. Under the profile that is in use, note the folder shown next to **Root Directory**. The budgets are in the `storage` folder inside it.
   - **Chrome, Edge or Brave:** enter `chrome://version` in the address bar and note the folder shown next to **Profile Path**. The budgets are in the `File System` folder inside it.
2. Close the browser, so that nothing changes while the files are read.
3. Create a new, empty folder, for example a folder named `actual-rescue` on your desktop, and open a terminal in it.
4. Run the commands for your system. On the first line, replace the text between the quotes with the full path of the `storage` or `File System` folder from step 1.

   On macOS and Linux:

   ```bash
   folder="/path/to/the/folder"
   count=0
   find "$folder" -type f -size +4k | while IFS= read -r file; do
     if [ "$(tail -c +4097 "$file" | head -c 15 | tr -d '\0')" = "SQLite format 3" ]; then
       count=$((count + 1))
       if ! mkdir "budget-$count"; then
         echo "Could not make the folder budget-$count. Nothing was saved for that budget."
       elif ! tail -c +4097 "$file" > "budget-$count/db.sqlite"; then
         rm -r "budget-$count"
         echo "Could not copy budget $count. Nothing was saved for it."
       else
         echo "{ \"budgetName\": \"Recovered budget $count\" }" > "budget-$count/metadata.json"
         if (cd "budget-$count" && { zip -q "../budget-$count.zip" db.sqlite metadata.json || python3 -m zipfile -c "../budget-$count.zip" db.sqlite metadata.json; }) 2>/dev/null; then
           rm -r "budget-$count"
           echo "Saved budget-$count.zip"
         else
           echo "Saved the folder budget-$count. Make a zip file of it yourself."
         fi
       fi
     elif [ "$(head -c 18 "$file" | tr -d '\0')" = "/db.sqlite-journal" ]; then
       echo "Warning: a budget was being saved when the browser stopped. One of the recovered budgets may be damaged."
     fi
   done
   ```

   On Windows, in PowerShell:

   ```powershell
   $folder = "C:\path\to\the\folder"
   $count = 0
   Get-ChildItem -LiteralPath $folder -Recurse -File | Where-Object { $_.Length -gt 4096 } | ForEach-Object {
     $source = [System.IO.File]::OpenRead($_.FullName)
     $name = New-Object byte[] 18
     $null = $source.Read($name, 0, 18)
     $start = New-Object byte[] 15
     $null = $source.Seek(4096, [System.IO.SeekOrigin]::Begin)
     $null = $source.Read($start, 0, 15)
     if ([System.Text.Encoding]::ASCII.GetString($start) -eq "SQLite format 3") {
       $count++
       $budget = Join-Path $PWD "budget-$count"
       if (Test-Path -LiteralPath $budget) {
         "Could not make the folder budget-$count. Nothing was saved for that budget."
       } else {
         try {
           $null = [System.IO.Directory]::CreateDirectory($budget)
           $null = $source.Seek(4096, [System.IO.SeekOrigin]::Begin)
           $target = [System.IO.File]::Create((Join-Path $budget "db.sqlite"))
           try { $source.CopyTo($target) } finally { $target.Close() }
           [System.IO.File]::WriteAllText((Join-Path $budget "metadata.json"), "{ `"budgetName`": `"Recovered budget $count`" }")
           try {
             Compress-Archive -LiteralPath (Join-Path $budget "db.sqlite"), (Join-Path $budget "metadata.json") -DestinationPath "$budget.zip" -ErrorAction Stop
             Remove-Item -LiteralPath $budget -Recurse
             "Saved budget-$count.zip"
           } catch {
             "Saved the folder budget-$count. Make a zip file of it yourself."
           }
         } catch {
           Remove-Item -LiteralPath $budget -Recurse -ErrorAction SilentlyContinue
           "Could not copy budget $count. Nothing was saved for it."
         }
       }
     } elseif ([System.Text.Encoding]::ASCII.GetString($name) -eq "/db.sqlite-journal") {
       "Warning: a budget was being saved when the browser stopped. One of the recovered budgets may be damaged."
     }
     $source.Close()
   }
   ```

   The commands look through that folder and save every budget they find as a zip file of its own, named `budget-1.zip`, `budget-2.zip` and so on.

   Where the commands cannot make a zip file, for example on a system that has no tool for it, they save a folder for that budget instead and say so. In that case make a separate zip file for each of those folders yourself: one for `budget-1`, another for `budget-2`, and so on. Do not put several folders into the same zip file.

   If the commands warn that a budget was being saved when the browser stopped, its last change may be only half written. Check each recovered budget with extra care after importing it.

5. Open Actual again. If it is connected to a sync server, each budget you import is uploaded to that server as a new file straight away. On the list of files select **Import file**, then **Actual**, then **Select file...** and choose one of the zip files. The budget opens under the name "Recovered budget 1". Do the same for the other zip files.

This works while the browser is still blocking its private file system. The budgets have no names in the browser's folder, so open each recovered budget to see which one it is. The entry that cannot be opened stays in the list of files.

Once a recovered budget looks right, [export it](../backup-restore/backup.md) or sync it with a server, so that a copy exists outside this browser.

## One Budget per Tab

On desktop browsers all tabs share one copy of the budget engine, so you can keep a budget open in several tabs. Private tabs in Safari are the exception: each one keeps its own separate storage, so a budget opened in one private tab is not shared with another. On iOS and Android each tab runs its own copy and the budget file can only be open in one of them; a second tab shows "already open in another tab" until the first one closes it.

## Going Back to the Previous Engine

For one release the previous engine is still available. Under **Settings → Advanced**, untick **Browser storage engine**: every budget in that browser is moved back, then the app reloads. The previous engine needs the `SharedArrayBuffer` headers again. In a fresh browser profile, opening Actual once with `?storage=legacy` added to the address has the same effect without moving anything.

## Where the Data Is

Everything stays on your device. The `actual` IndexedDB database lists your budget files and holds the small ones, such as `metadata.json`; the SQLite files live under `actual/pools/` in the private file system, or inside IndexedDB when the fallback is in use. If a budget exists only on one device, export it from time to time (**Settings → Export data**).

## Reporting Problems

Open an issue with the browser and version you used, what you were doing, and anything the browser console shows. If a budget failed to move, nothing was deleted: reloading the page tries again.
