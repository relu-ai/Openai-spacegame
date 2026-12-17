"""Headset tests. `npm test` runs them all, `python3 tests/run.py scan` runs those whose name contains "scan"."""
import sys, traceback
from harness import headset

SPEED = 'Math.hypot(...G_.w.s.v)'


def flying_and_braking(h):
    h.button('right', 'trigger', 0.6)
    h.wait(4000)
    fast = h.js(SPEED)
    assert fast > 1, fast
    h.button('right', 'trigger', 0)
    h.button('left', 'trigger', 1)
    h.until(f'{SPEED}<.3', 40)
    h.button('left', 'trigger', 0)


def scan_is_one_pulse_with_a_cooldown(h):
    h.wait(5000)
    before = h.js('G_.au.rings||0')
    for _ in range(3):
        h.scan()
    h.wait(500)
    assert h.js('G_.au.rings') == before + 1


def scan_identifies_the_hunter_then_times_out(h):
    h.wait(4000)
    h.place_hunter(100, yaw=-0.1)
    h.wait(1500)
    assert not h.js('G_.foeVis'), 'visible before the scan'
    h.scan()
    h.until('G_.foeVis', 20)
    h.shot('hunter-scanned')
    h.until('!G_.foeVis', 90)


def hunter_pulse_is_heard(h):
    h.wait(3000)
    h.place_hunter(170)
    h.js('G_.w.foe.pinged=G_.w.time-100')
    h.until('(G_.au.pulses||0)>0', 40)
    h.shot('hunter-pulse')


def nuke_breaks_rocks_and_kills_up_close(h):
    h.wait(2000)
    h.js("(()=>{const w=G_.w;w.t.p=w.s.p.map((x,i)=>x+[0,15,-60][i]);w.t.state='gone';G_.burst(w,null)})()")
    h.until('(G_.w.loose||[]).length>5', 30)
    h.shot('nuke')
    assert not h.js('G_.w.over')
    killed = h.js("""(()=>{const w=G_.w;for(let i=0;i<200;i++){const a=i*2.4,y=1-2*(i%20)/20,r=Math.sqrt(1-y*y),
      p=w.s.p.map((x,k)=>x+[Math.cos(a)*r,y,Math.sin(a)*r][k]*5);if(G_.clear(w,p,w.s.p)){w.t.p=p;G_.burst(w,null);return w.over==='hit'}}})()""")
    assert killed


def hunter_kills_a_sitting_duck_then_you_fly_again(h):
    h.wait(2000)
    h.place_hunter(130, quiet=False)
    h.until("G_.w.ts&&G_.w.ts.length>0", 60)
    h.until('(G_.au.counts||0)>0', 90)  # it commits, and you hear the countdown
    h.until("G_.w.over==='hit'", 120)
    h.until('!G_.w.over', 60)


TESTS = [
    flying_and_braking,
    scan_is_one_pulse_with_a_cooldown,
    scan_identifies_the_hunter_then_times_out,
    hunter_pulse_is_heard,
    nuke_breaks_rocks_and_kills_up_close,
    hunter_kills_a_sitting_duck_then_you_fly_again,
]

if __name__ == '__main__':
    wanted = sys.argv[1] if len(sys.argv) > 1 else ''
    failed = 0
    for test in [t for t in TESTS if wanted in t.__name__]:
        try:
            with headset() as h:
                test(h)
            print('ok    ', test.__name__, flush=True)
        except Exception:
            failed += 1
            print('FAILED', test.__name__, flush=True)
            traceback.print_exc()
    sys.exit(bool(failed))
