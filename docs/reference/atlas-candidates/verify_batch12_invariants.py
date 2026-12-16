"""Independent scientific invariants for the selected CA-12 and SA-13 charts."""
import mpmath as mp
from native_reference_batch12 import costa,epsilon
mp.mp.dps=35
def close(x,y=0,tol=mp.mpf('1e-22')):
    assert abs(x-y)<=tol*max(1,abs(y)),(x,y)
# Constant reaction, parametrization and energy normalized to a=g=1.
for t in [mp.mpf(j)/5 for j in range(-10,11)]:
    dx=(t**4-1)/2;dy=t*(1+t*t);speed=mp.sqrt(dx*dx+dy*dy)
    curvature=(dx*(1+3*t*t)-dy*2*t**3)/speed**3
    y=(1+t*t)**2/4
    close(2*y*curvature-dx/speed,-1)
# Jacobi elastica unit speed, curvature proportional to transverse position.
m=mp.mpf('.5')
def elastica(t):return 2*epsilon(t,m)-t,-mp.sqrt(2)*mp.ellipfun('cn',t,m)
for t in [mp.mpf(j)/3 for j in range(-12,13)]:
    sn,cn,dn=[mp.ellipfun(f,t,m) for f in ('sn','cn','dn')]
    dx=1-2*m*sn**2;dy=2*mp.sqrt(m)*sn*dn
    ddx=-4*m*sn*cn*dn;ddy=2*mp.sqrt(m)*cn*(dn**2-m*sn**2)
    close(dx*dx+dy*dy,1);close(dx*ddy-dy*ddx,-elastica(t)[1])
# Riemann circle foliation radius satisfies r'^2=r^4-1 and center speed r².
def r(u):return 1/mp.ellipfun('cn',mp.sqrt(2)*u,m)
def center(u):
    t=mp.sqrt(2)*u;sn,cn,dn=[mp.ellipfun(f,t,m) for f in ('sn','cn','dn')]
    return mp.sqrt(2)*(sn*dn/cn-epsilon(t,m)+t/2)
for u in [mp.mpf(j)/10 for j in range(-9,10)]:
    close(mp.diff(r,u)**2,r(u)**4-1);close(mp.diff(center,u),r(u)**2)
# Costa independent theta-function oracle: conformal and harmonic coordinates.
for u,v in [(mp.mpf('.2'),mp.mpf('.31')),(mp.mpf('.73'),mp.mpf('.4')),(mp.mpf('.5'),mp.mpf('.5')),(mp.mpf('.12'),mp.mpf('.8'))]:
    xu=mp.matrix([mp.diff(lambda x:costa(x,v)[i],u) for i in range(3)])
    xv=mp.matrix([mp.diff(lambda x:costa(u,x)[i],v) for i in range(3)])
    close(mp.fdot(xu,xv));close(mp.fdot(xu,xu),mp.fdot(xv,xv))
    for i in range(3):close(mp.diff(lambda x:costa(x,v)[i],u,2)+mp.diff(lambda x:costa(u,x)[i],v,2))
print('CA-12 / SA-13 independent reaction, elastica, circle foliation and Costa conformality/harmonicity PASS')
