---
'@spraxium/cli': minor
---

`spraxium dev` and `spraxium build` now make the option types of installed plugins available to the bot. To refresh your editor after changing packages, run the sync command.

~~~sh
spraxium plugin sync
~~~

New bot configs use package keys under `plugins`. Source maps stay available in development and production so slash command folder selectors can match the original files.
