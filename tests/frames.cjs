// Single synthetic solid teal frames (FFmpeg color=0x23cc90, libx264,
// yuv420p, SEI removed). No USB hardware or video file needed on the test host.
function color(sps,idr) {
    return {sps:[...Buffer.from(sps,'base64')],idr:[...Buffer.from(idr,'base64')]};
}
const tall=color('AAAAAWdkAAyssgSFNgIgAAADACAAAAZR4oVJAAAAAWjrw8siwA==','AAABZYiEBL/+6Mn8yx6lP87os25tOOYR6OmHV6jlHyI/EpT1s2L5enqFGYiidYABBAHOVnT4vyOAABxR');
const wide=color('AAAAAWdkAAyssgKCdgIgAAADACAAAAZR4oVJAAAAAWjrw8siwA==','AAABZYiEBL/+6Mn8yx6lP87os25tOOYR6OmHV6jlHyG0Yi8oiGAAMBFFCR4bZEReqdgcgAABEwf8cWymZiE=');
module.exports={tall,wide};
