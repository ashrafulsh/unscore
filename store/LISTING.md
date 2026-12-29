# Chrome Web Store: fields to paste

Upload `dist/unscore-1.1.0.zip`. Name and summary come from the package in all 18 languages. Descriptions for every language are in `store/descriptions.json`, built by `tools/build_descriptions.py`.

## Store listing

**Category:** Accessibility (alternative: Entertainment)

**Description (English)**

```
Unscore removes background music from YouTube and other sites while you watch, and keeps the voice.

Made for lectures, lessons, news, documentaries, podcasts and family viewing, whether you avoid music for religious reasons, find it distracting, or want to hear the speaker clearly.

ON YOUTUBE
• Starts by itself. No link to paste, no waiting.
• A pink and blue eraser in the player turns it on or off.
• Shorts and embedded videos work too.

ON OTHER SITES
• Open the popup and press the button, or press Alt+Shift+U.
• Tick "Always clean on this site" and it starts by itself there.

WHILE YOU DO OTHER THINGS
• Keeps cleaning in background tabs and minimised windows.
• Cleans several tabs at once and lists them in the popup.

YOUR CONTROL
• A slider sets how much music is removed.
• Hold a button to compare with the original.
• Light mode for older computers.

YOUR OWN FILES
• Open a video or audio file, listen without the music, and save the clean sound as WAV.

PRIVATE
• Everything runs on your device. No account, no server, no tracking, no ads.
• Free and open source.

GOOD TO KNOW
• Unscore keeps speech. Singing over instruments, including nasheeds with instruments, loses part of the voice.
• A short burst of music can slip through, mostly at the start of a tune.
• Copy-protected services such as Netflix don't work.

YouTube is a trademark of Google LLC. Unscore is not affiliated with or endorsed by Google.
```

**Description (Bengali)**

```
Unscore ভিডিও চলার সময়ই YouTube ও অন্য সাইটের ব্যাকগ্রাউন্ড মিউজিক মুছে দেয়, বক্তার কথা রেখে দেয়।

• YouTube-এ নিজে থেকেই চালু হয়। প্লেয়ারের ইরেজার বোতামে চালু বা বন্ধ করা যায়।
• অন্য সাইটে এক ক্লিকে বা Alt+Shift+U চেপে চালু করুন। চাইলে কোনো সাইটে সবসময় চালু রাখুন।
• অন্য ট্যাবে চললেও কাজ করে, একসাথে কয়েকটা ট্যাবেও।
• কতটা মিউজিক বাদ যাবে স্লাইডারে ঠিক করুন।
• নিজের ভিডিও বা অডিও ফাইল খুলে মিউজিক ছাড়া শুনুন, WAV হিসেবে সেভ করুন।
• সব কাজ আপনার ডিভাইসেই হয়। অ্যাকাউন্ট, সার্ভার, ট্র্যাকিং বা বিজ্ঞাপন নেই।

জেনে রাখুন: Unscore কথা বাঁচিয়ে রাখে, গান নয়। বাজনার সাথে গাওয়া গান বা নাশিদে গলাও খানিকটা নষ্ট হয়। সুরের শুরুতে অল্প সময়ের জন্য মিউজিক শোনা যেতে পারে।
```

**Description (Arabic)**

```
يحذف Unscore الموسيقى الخلفية من يوتيوب ومواقع أخرى أثناء المشاهدة ويُبقي صوت المتحدث.

• يبدأ وحده على يوتيوب، وزر الممحاة في المشغّل يشغّله أو يوقفه.
• على المواقع الأخرى بنقرة واحدة أو بالاختصار Alt+Shift+U، ويمكن جعله يعمل دائمًا على موقع تختاره.
• يستمر في العمل في التبويبات الخلفية، وفي عدة تبويبات معًا.
• شريط لتحديد مقدار الموسيقى المحذوفة.
• افتح ملف فيديو أو صوت، واسمعه بلا موسيقى، واحفظه بصيغة WAV.
• تتم المعالجة كلها على جهازك. بلا حساب ولا خادم ولا تتبع ولا إعلانات.

للعلم: يحافظ Unscore على الكلام لا على الغناء، فالأناشيد المصحوبة بآلات تفقد جزءًا من صوت المنشد. وقد تتسرب لحظة قصيرة من الموسيقى في بداية اللحن.
```

**Images** (all in `store/`)

| Field | File |
|---|---|
| Store icon | `extension/icons/128.png` |
| Screenshots, 1280x800, in this order | `screenshot-1.png` to `screenshot-5.png` |
| Small promo tile | `promo-small-440x280.png` |
| Marquee promo tile | `promo-marquee-1400x560.png` |

**Homepage URL:** https://ashrafulsh.github.io/unscore/
**Support URL:** https://github.com/ashrafulsh/unscore/issues

## Privacy practices

**Single purpose**

```
Unscore removes background music from the audio of web videos and local files and keeps the voice.
```

| Permission | Justification |
|---|---|
| storage | Saves the user's settings: removal strength, light mode and the sites where Unscore is turned off. |
| activeTab | When the user clicks Unscore or presses its shortcut on a site other than YouTube, gives temporary access to that tab so its audio can be cleaned. |
| scripting | Adds the audio cleaning script to the tab the user chose, or to sites the user allowed with "Always clean on this site". |
| offscreen | Plays the cleaned audio of a captured tab. A service worker can't play audio. |
| tabCapture (optional) | Requested only when a site doesn't let its audio be cleaned inside the page. Captures the audio of the tab the user chose. Nothing is recorded. |
| Host permission: youtube.com, youtube-nocookie.com | Cleans the audio in the YouTube player and adds the on/off button to it. |
| Optional host permissions | Requested for a single site when the user ticks "Always clean on this site". |

**Remote code:** No. The WebAssembly engine is inside the package.

**Data usage:** tick **Website content** only, because the audio of the page is processed on the device. Leave the rest unticked, then tick the three certifications.

**Privacy policy URL:** https://ashrafulsh.github.io/unscore/privacy/

## Distribution

Free, public, all regions.

## After it is approved

1. Put the store address in `store_url` in `site/config.json`, run `npm run site`, commit and push.
2. Add the site to Google Search Console with the address https://ashrafulsh.github.io/unscore/, put the code it gives you in `google_verification` in the same file, and submit `sitemap.xml`.
