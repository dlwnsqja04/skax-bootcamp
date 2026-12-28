// 구 정보 패널에 쓰는 예시(더미) 데이터. 실제 통계나 관측값이 아니다
// population: YEARS 순서대로 만 명, pm10·pm25: 그 구에 측정소 값이 없을 때만 쓴다
export const YEARS = [2019, 2020, 2021, 2022, 2023, 2024, 2025]

export const DISTRICT_INFO = {
  중구: { population: [7.8, 7.6, 7.5, 7.9, 8.8, 9.5, 9.9], weather: '맑음', temperature: 5.2, pm10: 38, pm25: 18 },
  동구: { population: [34.9, 34.4, 34.1, 34.3, 34.2, 34.0, 33.8], weather: '구름 조금', temperature: 4.1, pm10: 35, pm25: 17 },
  서구: { population: [17.7, 17.2, 16.7, 16.2, 16.4, 16.9, 17.1], weather: '흐림', temperature: 4.8, pm10: 44, pm25: 22 },
  남구: { population: [14.9, 14.6, 14.3, 14.1, 13.9, 13.8, 14.0], weather: '맑음', temperature: 4.6, pm10: 36, pm25: 17 },
  북구: { population: [43.9, 43.6, 43.2, 42.8, 42.2, 41.6, 41.2], weather: '구름 많음', temperature: 4.4, pm10: 41, pm25: 20 },
  수성구: { population: [42.8, 42.4, 41.7, 41.1, 40.9, 40.7, 40.5], weather: '맑음', temperature: 4.9, pm10: 34, pm25: 16 },
  달서구: { population: [56.9, 56.2, 55.1, 54.2, 53.3, 52.6, 52.0], weather: '구름 조금', temperature: 4.7, pm10: 42, pm25: 21 },
  군위군: { population: [2.4, 2.3, 2.3, 2.3, 2.3, 2.2, 2.2], weather: '구름 많음', temperature: 2.8, pm10: 32, pm25: 15 },
  달성군: { population: [25.8, 26.0, 26.2, 26.3, 26.2, 26.1, 26.0], weather: '흐림', temperature: 3.9, pm10: 39, pm25: 19 },
}
