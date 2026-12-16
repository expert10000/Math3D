"""Independent mpmath special function oracle for trusted offline catalogue data."""
import mpmath as mp
import sympy as sp
mp.mp.dps=35
def zeta(z):
    w=mp.pi*z
    q=mp.exp(-mp.pi)
    return mp.pi*z+mp.pi*mp.jtheta(1,w,q,1)/mp.jtheta(1,w,q)
def costa(u,v):
    z=mp.mpc(u,v);Z=zeta(z);P=-mp.diff(zeta,z);e1=2*mp.ellipk(mp.mpf('.5'))**2
    D=mp.pi/(2*e1)*(zeta(z-mp.mpf('.5'))-zeta(z-mp.j/2))
    return (-Z.real+mp.pi*u+D.real)/2,(Z.imag+mp.pi*v+D.imag)/2,mp.sqrt(2*mp.pi)/4*mp.log(abs((P-e1)/(P+e1)))
def epsilon(t,m):
    K=mp.ellipk(m);E=mp.ellipe(m);n=mp.floor((t+K)/(2*K));r=t-2*n*K
    phi=mp.asin(mp.ellipfun('sn',r,m))
    return 2*n*E+mp.ellipe(phi,m)
funcs={'jacobisn':lambda t,m:mp.ellipfun('sn',t,m),'jacobicn':lambda t,m:mp.ellipfun('cn',t,m),'jacobidn':lambda t,m:mp.ellipfun('dn',t,m),'jacobiepsilon':epsilon,
       'costax':lambda u,v:costa(u,v)[0],'costay':lambda u,v:costa(u,v)[1],'costaz':lambda u,v:costa(u,v)[2]}
locals_={name:sp.Function(name) for name in funcs}
locals_.update(elliptick=sp.elliptic_k,elliptice=sp.elliptic_e)
