const fs=require("fs"),path=require("path"),Module=require("module");
const dir="/Users/mustafakemalkara/obihub/obihub-mobile/dev";
let src=fs.readFileSync(path.join(dir,"mock-api.js"),"utf8").replace(".listen(8799",".listen(8798").replace('last_sync_error: "WooCommerce geçici olarak yanıt vermedi", last_sync_error_kind: "transient"',"last_sync_error: null").replace('auto_sync_status: "auth_failed", last_sync_error_kind: "auth"',"auto_sync_status: \"ok\"").split("elif.kaya@example.test").join("iletisim@ornekkozmetik.com");
const m=new Module(path.join(dir,"mock-api.js"));m.filename=path.join(dir,"mock-api.js");m.paths=Module._nodeModulePaths(dir);m._compile(src,m.filename);
