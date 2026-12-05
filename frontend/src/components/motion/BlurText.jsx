import { useInView } from '@/hooks/useInView'

export default function BlurText({ text, as: Tag = 'span', className = '', delay = 70, startDelay = 0 }) {
  const [ref, inView] = useInView()
  const words = text.split(' ')

  return (
    <Tag ref={ref} className={`blur-text ${inView ? 'is-in' : ''} ${className}`} aria-label={text}>
      {words.map((word, i) => (
        <span key={`${i}-${word}`} aria-hidden="true" style={{ animationDelay: `${startDelay + i * delay}ms` }}>
          {word}
          {i < words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </Tag>
  )
}
