"""Generate original, seamless ambient loops from seeded filtered noise and sine waves."""
from pathlib import Path
import wave
import numpy as np
rate=22050
seconds=20
n=rate*seconds
out=Path(__file__).resolve().parents[1]/'app/src/main/assets/audio'
out.mkdir(parents=True,exist_ok=True)
rng=np.random.default_rng(17)
t=np.arange(n)/rate
f=np.fft.rfftfreq(n,1/rate)
def noise(weight):
    a=np.fft.rfft(rng.normal(0,1,n))*weight
    a[0]=0
    x=np.fft.irfft(a,n=n)
    return x/max(np.std(x),1e-8)
def save(name,data):
    data=np.tanh(data)*.54
    with wave.open(str(out/(name+'.wav')),'wb') as w:
        w.setnchannels(1);w.setsampwidth(2);w.setframerate(rate)
        w.writeframes((data*32767).astype('<i2').tobytes())
rain=(noise((f+100)**-.42*np.exp(-(f/9000)**2))*.28 +noise((f+20)**-.75)*.13)
save('rain',rain)
ocean=(noise((f+24)**-.78*np.exp(-(f/3800)**2))*.25+noise((f+18)**-.55)*.08)*(.65+.32*np.sin(2*np.pi*.15*t)+.13*np.sin(2*np.pi*.25*t+1))
save('ocean',ocean)
cosmic=np.zeros(n)
for k,(hz,amp) in enumerate([(55,.10),(82.5,.08),(110,.07),(164.8,.045),(220,.025),(277.2,.016)]):
    hz=round(hz*seconds)/seconds
    cosmic+=amp*np.sin(2*np.pi*hz*t+k)*(.73+.27*np.sin(2*np.pi*(k%3+1)*.05*t+k))
cosmic+=noise((f+40)**-.8)*.014
save('cosmic',cosmic)
