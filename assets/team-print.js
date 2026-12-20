/* One browser print job per request; physical cutting is controlled by the printer driver. */
(function(){'use strict';let busy=false;window.MFBTeamPrint=Object.freeze({print(target=window){if(busy||!target||target.closed)return false;busy=true;try{target.focus();target.print();return true;}finally{busy=false;}}});})();
