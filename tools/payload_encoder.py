arr = {}
from pathlib import Path
import json
import base64

for path in Path("../payload").rglob("*"):
    if path.is_file():
        arr[str(path.relative_to("../payload").as_posix())] = base64.b64encode(path.read_bytes()).decode()



with open("../save/games/com.mojang/minecraftWorlds/j6v99CeJUKE=/resource_packs/payload_installer/hbui/encoded_payloads.js", "w") as f:
    f.write("window.encoded_payloads = ")
    json.dump(arr, f)
    f.write(";")
