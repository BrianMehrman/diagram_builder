/** Loads what tests of components need, and only for the files that run with a simulated browser */
if (typeof window !== 'undefined') await import('./setup.dom')

export {}
