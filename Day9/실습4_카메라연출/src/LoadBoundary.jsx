import { Component } from 'react'

// 모델을 불러오다 생긴 오류를 잡아 알린다(React에서 이 기능은 클래스로만 만들 수 있다)
export default class LoadBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onError()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}
