import { createContext } from 'react'

// The current restaurant's own logo and name
export type BrandInfo = { logoUrl: string | null; name: string }

export const BrandContext = createContext<BrandInfo>({ logoUrl: null, name: '' })
