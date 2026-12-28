const core=require("../../core/src/index.js");
const storage=core.makeStorage({get:k=>localStorage.getItem(k),set:(k,v)=>localStorage.setItem(k,v),remove:k=>localStorage.removeItem(k)},{quotaBytes:5*1024*1024});
module.exports={storage};
