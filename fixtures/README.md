# Motion fixtures

Each `.csv` holds one swim: `t` (s), `yaw` (rad, anticlockwise positive), `accel` (g, magnitude without gravity) and `rotation` (rad/s, magnitude).
Each `.json` holds what the detector must report. The Swift and Kotlin libraries are both tested against every file.

**Every file here is synthetic**, made by `generate.mjs`. They prove the two libraries behave the same and handle known cases.
They do not prove that detection works in a pool. Real recordings from Milestone 1 will be added beside them, marked `"synthetic": false`.
