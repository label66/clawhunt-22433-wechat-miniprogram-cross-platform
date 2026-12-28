const core=require("../../../core/src/index.js");
Page({onUnload(){if(this._ac)this._ac.abort();},
async onLoad(){this._ac=new AbortController();
 const sys=wx.getSystemInfoSync();const menu=wx.getMenuButtonBoundingClientRect();
 this.setData({navHeight:core.computeNavHeight(sys,menu)});}})
