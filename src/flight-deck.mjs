// Renderer-independent seated cockpit utilities and in-headset UI commands.
import {clamp} from './math.mjs';

// A positive rotation about Y maps a rightward-facing view back to the nose.
// Keep the physical pitch and roll; translating/yawing the tracking origin is
// enough to centre a seated pilot without introducing artificial head tilt.
export function seatCalibration(position,orientation){
  const {x,y,z,w}=orientation;
  const forwardX=-2*(x*z+w*y),forwardZ=-(1-2*(x*x+y*y));
  const yaw=Math.hypot(forwardX,forwardZ)>.12?Math.atan2(forwardX,-forwardZ):0;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return {yaw,position:[-position.x*c-position.z*s,-position.y,position.x*s-position.z*c]};
}
export function headsetCommand(input,mode,paused){
  if(input.recenter)return 'RECENTER';
  if(mode==='menu'){
    if(input.menuRight)return 'START';
    if(input.menuLeft)return 'NEXT';
  }else if(mode==='result'){
    if(input.menuRight)return 'REPLAY';
    if(input.menuLeft)return 'OPERATIONS';
  }else if(mode==='game'){
    if(paused){
      if(input.menuRight)return 'RESUME';
      if(input.menuLeft)return 'OPERATIONS';
    }else if(input.menuRight||input.menuLeft)return 'PAUSE';
  }
  return null;
}
// Derived flight-director data. Positive bearing/height mean right/up.
// Always preserve negative closing rates: they reveal an outbound drift.
export function navigationReadout(d){
  const degrees=Math.round(Math.abs(d.bearing)*180/Math.PI),height=Math.round(d.vertical);
  return {
    heading:degrees<=5?'ON BEARING':(d.bearing<0?'LEFT ':'RIGHT ')+degrees+'°',
    altitude:Math.abs(height)<=3?'LEVEL':(height<0?'DOWN ':'UP ')+Math.abs(height)+'m',
    arrow:clamp(d.bearing/(Math.PI/2),-1,1),
    range:Math.round(d.range),
    closing:Math.round(d.closingSpeed),
    overspeed:d.speed>=d.objective.speed&&d.range<d.objective.range+d.stoppingDistance+35
  };
}
