// NCSS pedon and adjacent-pixel land-use transitions, 1985–2024
// Study area: Eight counties surrounding Houston, Texas
// Land-use data: USFS LCMS v2024-10
// NCSS pedon data from NCSS lab data mart 
// SSURGO soil attributes from SSURGO database
// The script identifies NCSS pedons located on pixels that
// changed to Developed and changed pixels within 30 m of each
// pedon. gSSURGO map-unit attributes are added to each result for soil information
// The transition-year slider runs from 1986 to 2024 (1986 represents the 1985–1986 transition).

// Input data
var pedonAsset =
  'projects/your-project/assets/NCSS_pedon_with_sampling_year_pb';

var lcmsCollection =
  'USFS/GTAC/LCMS/v2024-10'; 

var countyDataset =
  'FAO/GAUL_SIMPLIFIED_500m/2015/level2';

var SSURGO_ASSET =
  'projects/ee-malihamomtaj/assets/mukey_musym_soil_order';
  
// 1. Analysis settings
var firstTransitionYear = 1986;
var lastTransitionYear = 2024;
var analysisScale = 30;
var neighborDistance = 30;

//Study area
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

// 2. Input data
//NCSS pedon CSV
var pedons = ee.FeatureCollection(
  'projects/ee-malihamomtaj/assets/NCSS_pedon_with_sampling_year_pb'
);

var counties = ee.FeatureCollection(
  'FAO/GAUL_SIMPLIFIED_500m/2015/level2'
)
  .filter(ee.Filter.eq('ADM1_NAME', 'Texas'))
  .filter(ee.Filter.inList('ADM2_NAME', countyNames));

var studyArea = counties.geometry();

//SSURGO data of NCSS pedon in study area
var soilMapUnits = ee.FeatureCollection(
  'projects/ee-malihamomtaj/assets/mukey_musym_soil_order'
)
  .filterBounds(studyArea)
  .map(function(feature) {
    return feature
      .intersection(studyArea, ee.ErrorMargin(1))
      .set({
        MUNAME: feature.get('muname'),
        TAXORDER: feature.get('taxorder')
      });
  });

var lcms = ee.ImageCollection(
  'USFS/GTAC/LCMS/v2024-10'
)
  .filterDate('1985-01-01', '2025-01-01')
  .filterBounds(studyArea);

Map.centerObject(studyArea, 8);

// 3. Transition classes
// LCMS Land Use values:
//
// 1 = Agriculture
// 2 = Developed
// 3 = Forest
// 4 = Other
// 5 = Rangeland or Pasture
//
// Transition values created for this analysis:
//
// 1 = Agriculture to Developed
// 2 = Forest to Developed
// 3 = Rangeland or Pasture to Developed
// 4 = Other to Developed
// 0 = No selected transition

var transitionLabels = [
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

var transitionColorLookup = ee.Dictionary({
  '1': transitionColors[0],
  '2': transitionColors[1],
  '3': transitionColors[2],
  '4': transitionColors[3]
});

var transitionDisplay = {
  min: 1,
  max: 4,
  palette: transitionColors
};


// 4. Map visualization
var allPedonSymbols = pedons.style({
  color: 'FFD700',
  pointSize: 6,
  pointShape: 'circle'
});

var soilMapUnitLines = soilMapUnits.style({
  color: 'B5B867',
  fillColor: '00000000',
  width: 1
});

var countyLines = counties.style({
  color: '000000',
  fillColor: '00000000',
  width: 1
});

var studyAreaBase = ee.Image.constant(1)
  .clip(studyArea)
  .visualize({
    min: 1,
    max: 1,
    palette: ['FFFFFF']
  });


// 5. Get the LCMS Land Use image for one year

function getLandUseImage(year) {

  year = ee.Number(year).toInt();

  var startDate = ee.Date.fromYMD(year, 1, 1);
  var endDate = startDate.advance(1, 'year');

  var annualImage = lcms
    .filterDate(startDate, endDate)
    .first();

  return ee.Image(annualImage)
    .select('Land_Use')
    .clip(studyArea);
}


// 6. Create a transition image for one year pair

function createTransitionImage(transitionYear) {

  transitionYear = ee.Number(transitionYear).toInt();

  var previousYear = transitionYear.subtract(1);

  var previousLandUse = getLandUseImage(previousYear);
  var currentLandUse = getLandUseImage(transitionYear);

  return ee.Image(0)

    .where(
      previousLandUse.eq(1).and(currentLandUse.eq(2)),
      1
    )

    .where(
      previousLandUse.eq(3).and(currentLandUse.eq(2)),
      2
    )

    .where(
      previousLandUse.eq(5).and(currentLandUse.eq(2)),
      3
    )

    .where(
      previousLandUse.eq(4).and(currentLandUse.eq(2)),
      4
    )

    .rename('transition')
    .clip(studyArea);
}


// 7. Add SSURGO attributes

function addSoilAttributes(feature) {

  feature = ee.Feature(feature);

  var matchingSoilUnits = soilMapUnits.filterBounds(
    feature.geometry()
  );

  var soilUnit = ee.Feature(matchingSoilUnits.first());
  var soilUnitFound = matchingSoilUnits.size().gt(0);

  return feature.set({
    AREASYMBOL: ee.Algorithms.If(
      soilUnitFound,
      soilUnit.get('AREASYMBOL'),
      null
    ),

    MUSYM: ee.Algorithms.If(
      soilUnitFound,
      soilUnit.get('MUSYM'),
      null
    ),

    MUKEY: ee.Algorithms.If(
      soilUnitFound,
      soilUnit.get('MUKEY'),
      null
    ),

    MUNAME: ee.Algorithms.If(
      soilUnitFound,
      soilUnit.get('MUNAME'),
      null
    ),

    TAXORDER: ee.Algorithms.If(
      soilUnitFound,
      soilUnit.get('TAXORDER'),
      null
    )
  });
}


// 8. Add a map symbol based on transition type

function addTransitionStyle(feature, pointSize, pointShape) {

  feature = ee.Feature(feature);

  var transitionCode = ee.Number(
    feature.get('transition')
  ).toInt();

  var transitionColor = transitionColorLookup.get(
    transitionCode.format()
  );

  return feature.set('style', {
    color: transitionColor,
    pointSize: pointSize,
    pointShape: pointShape
  });
}


// 9. Find pedons located on changed pixels

function findChangedPedons(transitionImage, transitionYear) {

  return transitionImage
    .sampleRegions({
      collection: pedons,
      scale: analysisScale,
      geometries: true,
      tileScale: 4
    })
    .filter(ee.Filter.gt('transition', 0))
    .map(function(feature) {
      return feature.set({
        transitionYear: transitionYear
      });
    })
    .map(addSoilAttributes);
}

// 10. Find changed pixels near pedons
function findAdjacentTransitions(transitionImage, transitionYear) {

  var emptyCollection = ee.FeatureCollection([]);

  var adjacentPixels = pedons.iterate(
    function(pedon, accumulatedResults) {

      pedon = ee.Feature(pedon);

      accumulatedResults = ee.FeatureCollection(
        accumulatedResults
      );

      var searchArea = pedon
        .geometry()
        .buffer(neighborDistance);

      var sampledPixels = transitionImage
        .sample({
          region: searchArea,
          scale: analysisScale,
          geometries: true,
          tileScale: 4
        })
        .filter(ee.Filter.gt('transition', 0))
        .map(function(pixel) {
          return pixel.set({
            upedonid: pedon.get('upedonid'),
            Yearlabel: pedon.get('Yearlabel'),
            transitionYear: transitionYear
          });
        });

      return accumulatedResults.merge(sampledPixels);

    },
    emptyCollection
  );

  return ee.FeatureCollection(adjacentPixels)
    .map(addSoilAttributes);
}


// 11. Print changed pedons

function printChangedPedons(
  changedPedons,
  transitionYear
) {

  changedPedons.evaluate(function(result) {

    print('Changed Points for Year:');
    print(transitionYear);

    if (
      !result ||
      !result.features ||
      result.features.length === 0
    ) {
      print(
        'No changed pedon points found for year ' +
        transitionYear
      );
      return;
    }

    result.features.forEach(function(feature) {

      var properties = feature.properties;
      var transitionCode = properties.transition;

      var transitionName =
        transitionLabels[transitionCode - 1];

      print(
        'Pedon ID: ' +
        properties.upedonid + '\n' +

        'Sample Year: ' +
        properties.Yearlabel + '\n' +

        'Transition Year: ' +
        transitionYear + '\n' +

        'Type: ' +
        transitionName + '\n' +

        'MUSYM: ' +
        properties.MUSYM + '\n' +

        'AREASYMBOL: ' +
        properties.AREASYMBOL + '\n' +

        'MAPUNITKEY: ' +
        properties.MUKEY + '\n' +

        'MUNAME: ' +
        properties.MUNAME + '\n' +

        'TAXORDER: ' +
        properties.TAXORDER + '\n' +

        'Coordinates: ' +
        feature.geometry.coordinates
      );
    });
  });
}


// 12. Print changed adjacent pixels
function printAdjacentTransitions(
  adjacentTransitions,
  transitionYear
) {

  adjacentTransitions.evaluate(function(result) {

    print('Adjacent (Neighbor) Pixels for Year:');
    print(transitionYear);

    if (
      !result ||
      !result.features ||
      result.features.length === 0
    ) {
      print(
        'No changed neighboring pixels found for year ' +
        transitionYear
      );
      return;
    }

    result.features.forEach(function(feature) {

      var properties = feature.properties;
      var transitionCode = properties.transition;

      var transitionName =
        transitionLabels[transitionCode - 1];

      print(
        'Pedon ID: ' +
        properties.upedonid + '\n' +

        'Sample Year: ' +
        properties.Yearlabel + '\n' +

        'Transition Year: ' +
        transitionYear + '\n' +

        'Type: ' +
        transitionName + '\n' +

        'MUSYM: ' +
        properties.MUSYM + '\n' +

        'AREASYMBOL: ' +
        properties.AREASYMBOL + '\n' +

        'MAPUNITKEY: ' +
        properties.MUKEY + '\n' +

        'MUNAME: ' +
        properties.MUNAME + '\n' +

        'TAXORDER: ' +
        properties.TAXORDER + '\n' +

        'Coordinates: ' +
        feature.geometry.coordinates
      );
    });
  });
}

// 13. Display one transition year
var displayedYearLabel = ui.Label({
  value: '',
  style: {
    fontWeight: 'bold',
    fontSize: '15px',
    margin: '0 0 5px 0'
  }
});

function displayTransitionYear(transitionYear) {

  transitionYear = Math.round(transitionYear);

  var previousYear = transitionYear - 1;

  var transitionImage = createTransitionImage(
    transitionYear
  );

  var displayedTransitions = transitionImage.selfMask();

  var changedPedons = findChangedPedons(
    transitionImage,
    transitionYear
  );

  var adjacentTransitions = findAdjacentTransitions(
    transitionImage,
    transitionYear
  );

  var changedPedonSymbols = changedPedons
    .map(function(feature) {
      return addTransitionStyle(
        feature,
        7,
        'square'
      );
    })
    .style({
      styleProperty: 'style',
      neighborhood: 8
    });

  var adjacentPixelSymbols = adjacentTransitions
    .map(function(feature) {
      return addTransitionStyle(
        feature,
        7,
        'square'
      );
    })
    .style({
      styleProperty: 'style',
      neighborhood: 8
    });

  Map.layers().reset();
Map.addLayer(
  studyAreaBase,
  {},
  'Study area',
  true
);



  Map.addLayer(
    displayedTransitions,
    transitionDisplay,
    'Land-use transitions ' +
      previousYear +
      '-' +
      transitionYear
  );

  Map.addLayer(
    soilMapUnitLines,
    {},
    'SSURGO map units',
    false
  );

  Map.addLayer(
    allPedonSymbols,
    {},
    'All NCSS pedons'
  );

  Map.addLayer(
    changedPedonSymbols,
    {},
    'Changed pedons'
  );

  Map.addLayer(
    adjacentPixelSymbols,
    {},
    'Changed adjacent pixels'
  );

  Map.addLayer(
    countyLines,
    {},
    'County boundaries'
  );

  displayedYearLabel.setValue(
    'Displayed transition period: ' +
    previousYear +
    '-' +
    transitionYear
  );

  printChangedPedons(
    changedPedons,
    transitionYear
  );

  printAdjacentTransitions(
    adjacentTransitions,
    transitionYear
  );
}

// 14. Year slider
var yearSlider = ui.Slider({
  min: firstTransitionYear,
  max: lastTransitionYear,
  value: firstTransitionYear,
  step: 1,

  style: {
    width: '400px'
  },

  onChange: function(transitionYear) {
    displayTransitionYear(
      Math.round(transitionYear)
    );
  }
});

var sliderPanel = ui.Panel({
  widgets: [
    displayedYearLabel,

    ui.Label({
      value: 'Select the transition year'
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

// 15. Legend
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

  for (
    var i = 0;
    i < transitionLabels.length;
    i++
  ) {

    var colorBox = ui.Label({
      style: {
        backgroundColor: transitionColors[i],
        padding: '8px',
        margin: '0 6px 4px 0'
      }
    });

    var transitionLabel = ui.Label({
      value: transitionLabels[i],
      style: {
        margin: '0 0 4px 0'
      }
    });

    var legendRow = ui.Panel({
      widgets: [
        colorBox,
        transitionLabel
      ],

      layout: ui.Panel.Layout.Flow(
        'horizontal'
      )
    });

    legend.add(legendRow);
  }

  Map.add(legend);
}

addLegend();

// 16. Display the first year pair
displayTransitionYear(firstTransitionYear);

