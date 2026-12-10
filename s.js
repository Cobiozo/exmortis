const {chromium}=require('playwright');chromium.launch().then(b=>{console.log('LAUNCH_OK');return b.close()}).catch(e=>console.log(e.message.slice(0,150)))
