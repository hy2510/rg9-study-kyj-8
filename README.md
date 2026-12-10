# readinggate-study-9th

## 로컬 개발

1. Node.js 24를 사용합니다. nvm을 쓰는 경우 이 폴더에서 `nvm install`과 `nvm use`를 실행합니다.
2. 이 폴더에서 `npm ci`로 의존성을 설치한 뒤 `npm run dev`로 학습 앱(3030)을 실행합니다.
3. `../rg8-homepage-wis-7`에서 `npm run dev -- --hostname 0.0.0.0 --port 3000`으로 홈페이지를 실행합니다.
4. PC는 `http://localhost:3000`에서, 같은 Wi-Fi의 휴대폰은 `http://<PC의 LAN IP>:3000`에서 홈페이지를 열고 도서의 Start를 누릅니다.

홈페이지의 개발 프록시가 학습 화면을 3030 포트로 전달합니다. 휴대폰의 코드 변경 자동 반영에는 3030 포트 접근도 필요합니다.
모바일 브라우저에서 마이크나 교차 출처 격리가 필요한 기능을 검증하려면 신뢰할 수 있는 HTTPS 환경을 사용합니다.

# 참고자료

화면 기획 : https://www.figma.com/slides/Ru60tXknS2wwySIYSen4NG/RG-9%EC%B0%A8-%ED%95%99%EC%8A%B5-%EC%8B%9C%EB%82%98%EB%A6%AC%EC%98%A4---%EA%B8%B0%ED%9A%8D-%EC%88%98%EC%A0%95--2025.12.17-?node-id=1-95&t=3kwpUJn7vTyYpXdV-0

학습 방식 : https://app.notion.com/p/37910d0241c080988d0ce58c4bea9247

<br>

# 특이 사항

1. 별점 기능 제거
2. Moview Book 제거

# 학습 플로우

1. Reading(EB)
2. Act1 - PB는 바로 Act1 시작
3. Study
4. Result

# 컨테이너 구조
