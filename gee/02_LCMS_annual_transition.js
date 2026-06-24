// AUTOMATICALLY GENERATED: location from saved link.
Map.setCenter(264.8, 34.8, 4)

// LCMS annual land-use transition 
// Study period: 1985-2024
// Study area:
// Harris, Fort Bend, Montgomery, Liberty, Chambers,
// Galveston, Brazoria, and Waller counties, Texas
// Dataset used:
// USFS Landscape Change Monitoring System v2024-10
// This script:
// 1. Defines the eight-county study area surrounding Houston
// 2. Compares consecutive annual LCMS Land Use images from 1985-2024
// 3. Identifies four land-use transitions to Developed(agriculture, forest,rangeland,other to developed)
// 4. Displays each annual transition using a year slider.
// 5. Prints statistics for the selected year pair and total for each year
// 6. Exports annual transition statistics to a CSV file.

// 1. Analysis settings
var firstYear = 1985;
var lastYear = 2024;
var analysisScale = 30; //LCMS pixel size

// Area of one 30 m × 30 m LCMS pixel in square kilometers.
var pixelAreaKm2 = 0.0009;

// 2. Study area
var countyNames = [
  'Harris',
  'Fort Bend',
  'Montgomery',
  'Liberty',
  'Chambers',
  'Galveston',
  'Brazoria',
  'Waller'
];

var administrativeBoundaries = ee.FeatureCollection(
  'FAO/GAUL_SIMPLIFIED_500m/2015/level2'
);

var studyCounties = administrativeBoundaries
  .filter(ee.Filter.eq('ADM1_NAME', 'Texas'))
  .filter(ee.Filter.inList('ADM2_NAME', countyNames));

var studyArea = studyCounties.geometry();

Map.centerObject(studyArea, 8);

// 3. Import LCMS dataset
var lcmsCollection = ee.ImageCollection(
  'USFS/GTAC/LCMS/v2024-10'
)
  .filterDate(firstYear + '-01-01', (lastYear + 1) + '-01-01')
  .filterBounds(studyArea);

// 4. Transition classes
// LCMS Land Use codes:
// 1 = Agriculture
// 2 = Developed
// 3 = Forest
// 4 = Other
// 5 = Rangeland or Pasture
//
// Transition image codes:
//
// 1 = Agriculture to Developed
// 2 = Forest to Developed
// 3 = Rangeland or Pasture to Developed
// 4 = Other to Developed
// 0 = No transition

var transitionNames = [
  'Agriculture to Developed',
  'Forest to Developed',
  'Rangeland or Pasture to Developed',
  'Other to Developed'
];

var transitionColors = [
  '#ff4c4c',
  '#6aa84f',
  '#674ea7',
  '#741b47'
];

var transitionVisualization = {
  min: 1,
  max: 4,
  palette: transitionColors
};

// 5. Get the LCMS Land Use image for one year

function getLandUseImage(year) {

  year = ee.Number(year).toInt();

  var startDate = ee.Date.fromYMD(year, 1, 1);
  var endDate = startDate.advance(1, 'year');

  var annualImage = lcmsCollection
    .filterDate(startDate, endDate)
    .first();

  return ee.Image(annualImage)
    .select('Land_Use')
    .clip(studyArea);
}

// 6. Create a transition image for one year pair

function createTransitionImage(startYear) {

  startYear = ee.Number(startYear).toInt();

  var currentLandUse = getLandUseImage(startYear);
  var nextLandUse = getLandUseImage(startYear.add(1));

  var transitionImage = ee.Image(0)

    .where(
      currentLandUse.eq(1).and(nextLandUse.eq(2)),
      1
    )

    .where(
      currentLandUse.eq(3).and(nextLandUse.eq(2)),
      2
    )

    .where(
      currentLandUse.eq(5).and(nextLandUse.eq(2)),
      3
    )

    .where(
      currentLandUse.eq(4).and(nextLandUse.eq(2)),
      4
    )

    .rename('transition')
    .clip(studyArea);

  return transitionImage;
}

// 7. Calculate statistics for one year pair

function createAnnualSummary(startYear) {

  startYear = ee.Number(startYear).toInt();

  var transitionImage = createTransitionImage(startYear);

  var histogramResult = transitionImage.reduceRegion({
    reducer: ee.Reducer.frequencyHistogram(),
    geometry: studyArea,
    scale: analysisScale,
    maxPixels: 1e13,
    tileScale: 4
  });

  var rawHistogram = histogramResult.get('transition');

  var transitionCounts = ee.Dictionary(
    ee.Algorithms.If(
      rawHistogram,
      rawHistogram,
      ee.Dictionary({})
    )
  );

  // Default values prevent errors when a transition class
  // does not occur during a particular year pair.
  transitionCounts = ee.Dictionary({
    '1': 0,
    '2': 0,
    '3': 0,
    '4': 0
  }).combine(transitionCounts, true);

  var agriculturePixels = ee.Number(transitionCounts.get('1'));
  var forestPixels = ee.Number(transitionCounts.get('2'));
  var rangelandPixels = ee.Number(transitionCounts.get('3'));
  var otherPixels = ee.Number(transitionCounts.get('4'));

  var agricultureArea = agriculturePixels.multiply(pixelAreaKm2);
  var forestArea = forestPixels.multiply(pixelAreaKm2);
  var rangelandArea = rangelandPixels.multiply(pixelAreaKm2);
  var otherArea = otherPixels.multiply(pixelAreaKm2);

  var totalTransitionPixels = agriculturePixels
    .add(forestPixels)
    .add(rangelandPixels)
    .add(otherPixels);

  var totalTransitionArea = agricultureArea
    .add(forestArea)
    .add(rangelandArea)
    .add(otherArea);

  return ee.Feature(null, {
    start_year: startYear,
    end_year: startYear.add(1),

    year_pair: startYear
      .format('%d')
      .cat('-')
      .cat(startYear.add(1).format('%d')),

    agriculture_to_developed_pixels: agriculturePixels,
    forest_to_developed_pixels: forestPixels,
    rangeland_or_pasture_to_developed_pixels: rangelandPixels,
    other_to_developed_pixels: otherPixels,
    total_transition_pixels: totalTransitionPixels,

    agriculture_to_developed_km2: agricultureArea,
    forest_to_developed_km2: forestArea,
    rangeland_or_pasture_to_developed_km2: rangelandArea,
    other_to_developed_km2: otherArea,
    total_transition_km2: totalTransitionArea
  });
}

// 8. Visualization
var StudyArea = ee.Image.constant(1)
  .clip(studyArea)
  .visualize({
    min: 0,
    max: 1,
    palette: ['FFFFFF']
  });

var countyOutlines = studyCounties.style({
  color: '000000',
  fillColor: '00000000',
  width: 1
});

// 9. Year pair label
var displayedYearLabel = ui.Label({
  value: '',
  style: {
    fontWeight: 'bold',
    fontSize: '15px',
    margin: '0 0 6px 0'
  }
});

// 10. Display the selected transition period

function displayTransitionPeriod(startYear) {

  startYear = Math.round(startYear);

  var endYear = startYear + 1;

  var transitionImage = createTransitionImage(startYear);

  // Hide pixels with a value of zero.
  var displayedTransitions = transitionImage.selfMask();

  // Remove the previous image layers before displaying
  // the newly selected year pair.
  Map.layers().reset();

  Map.addLayer(
    StudyArea,
    {},
    'study-area',
    true
  );

  Map.addLayer(
    displayedTransitions,
    transitionVisualization,
    'Transitions ' + startYear + '-' + endYear,
    true
  );

  Map.addLayer(
    countyOutlines,
    {},
    'County boundaries',
    true
  );

  displayedYearLabel.setValue(
    'Displayed transition period: ' +
    startYear +
    '-' +
    endYear
  );

  // Print statistics for the selected year pair.
  print(
    'Transition statistics for ' + startYear + '-' + endYear,
    createAnnualSummary(startYear)
  );
}

// 11. Year slider
var yearSlider = ui.Slider({
  min: firstYear,
  max: lastYear - 1,
  value: firstYear,
  step: 1,
  style: {
    width: '420px'
  },
  onChange: displayTransitionPeriod
});

var sliderPanel = ui.Panel({
  widgets: [
    displayedYearLabel,

    ui.Label({
      value: 'Select the first year of the transition period',
      style: {
        margin: '0 0 3px 0'
      }
    }),

    yearSlider
  ],

  style: {
    position: 'top-center',
    padding: '8px 12px',
    backgroundColor: 'FFFFFF'
  }
});

Map.add(sliderPanel);

// 12. legend
function addLegend() {

  var legend = ui.Panel({
    style: {
      position: 'bottom-right',
      padding: '8px 12px',
      backgroundColor: 'FFFFFF'
    }
  });

  legend.add(
    ui.Label({
      value: 'Land-use transitions',
      style: {
        fontWeight: 'bold',
        fontSize: '14px',
        margin: '0 0 6px 0'
      }
    })
  );

  for (var i = 0; i < transitionNames.length; i++) {

    var colorBox = ui.Label({
      style: {
        backgroundColor: transitionColors[i],
        padding: '8px',
        margin: '0 6px 4px 0'
      }
    });

    var classLabel = ui.Label({
      value: transitionNames[i],
      style: {
        margin: '0 0 4px 0'
      }
    });

    var legendRow = ui.Panel({
      widgets: [
        colorBox,
        classLabel
      ],
      layout: ui.Panel.Layout.Flow('horizontal')
    });

    legend.add(legendRow);
  }

  Map.add(legend);
}

addLegend();

// 13. Create the annual CSV table

// The table includes one row for each year pair.
var transitionStartYears = ee.List.sequence(
  firstYear,
  lastYear - 1
);

var annualTransitionTable = ee.FeatureCollection(
  transitionStartYears.map(createAnnualSummary)
);

// 14. Export the annual statistics to Google Drive
Export.table.toDrive({
  collection: annualTransitionTable,

  description:
    'USFS_LCMS_Annual_Transitions_to_Developed_1985_2024',

  fileNamePrefix:
    'USFS_LCMS_Annual_Transitions_to_Developed_1985_2024',

  fileFormat: 'CSV',

  selectors: [
    'start_year',
    'end_year',
    'year_pair',

    'agriculture_to_developed_pixels',
    'forest_to_developed_pixels',
    'rangeland_or_pasture_to_developed_pixels',
    'other_to_developed_pixels',
    'total_transition_pixels',

    'agriculture_to_developed_km2',
    'forest_to_developed_km2',
    'rangeland_or_pasture_to_developed_km2',
    'other_to_developed_km2',
    'total_transition_km2'
  ]
});

// 15. Display the first year pair
displayTransitionPeriod(firstYear);